import { useEffect, useRef, useState } from "react";
import { api } from "./api";

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString("es-CO", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export default function RequestChat({
  open,
  onClose,
  request,
  counterpartName,
  productName,
  token,
  currentUserId,
  onRead,
}) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef(null);
  const lastIdRef = useRef(0);

  async function markRead() {
    if (!request?.id || !token) return;
    try {
      await api(`/api/requests/${request.id}/messages/read`, {
        method: "POST",
        token,
      });
      onRead?.();
    } catch {
      // silencioso: no bloquea el chat
    }
  }

  useEffect(() => {
    if (!open || !request?.id || !token) return undefined;

    let cancelled = false;
    lastIdRef.current = 0;
    setMessages([]);
    setError("");
    setText("");
    setLoading(true);

    async function fetchMessages({ incremental } = {}) {
      try {
        const after = incremental ? lastIdRef.current : 0;
        const path =
          after > 0
            ? `/api/requests/${request.id}/messages?after=${after}`
            : `/api/requests/${request.id}/messages`;
        const items = await api(path, { token });
        if (cancelled) return;

        if (!incremental) {
          setMessages(items);
        } else if (items.length) {
          setMessages((prev) => {
            const known = new Set(prev.map((m) => m.id));
            const fresh = items.filter((m) => !known.has(m.id));
            return fresh.length ? [...prev, ...fresh] : prev;
          });
        }

        if (items.length) {
          lastIdRef.current = Math.max(
            lastIdRef.current,
            ...items.map((m) => m.id)
          );
          await markRead();
        } else if (!incremental) {
          await markRead();
        }
        setError("");
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchMessages({ incremental: false });
    const timer = window.setInterval(
      () => fetchMessages({ incremental: true }),
      3000
    );

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [open, request?.id, token]);

  useEffect(() => {
    if (!listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, open]);

  async function handleSend(e) {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending || !request?.id) return;

    setSending(true);
    setError("");
    try {
      const created = await api(`/api/requests/${request.id}/messages`, {
        method: "POST",
        token,
        body: { body },
      });
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created]
      );
      lastIdRef.current = Math.max(lastIdRef.current, created.id);
      setText("");
      onRead?.();
      window.dispatchEvent(new Event("agrimarket:chat-changed"));
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  if (!open) return null;

  return (
    <div className="chat-backdrop" onClick={onClose} role="presentation">
      <div
        className="chat-panel chat-panel-live"
        role="dialog"
        aria-modal="true"
        aria-labelledby="chat-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="chat-header">
          <div>
            <h3 id="chat-title">Chat con {counterpartName}</h3>
            <p className="muted">{productName}</p>
          </div>
          <button type="button" className="secondary chat-close" onClick={onClose}>
            Cerrar
          </button>
        </header>

        <div className="chat-messages" ref={listRef}>
          {loading && !messages.length && (
            <div className="chat-bubble system">Cargando conversación...</div>
          )}
          {!loading && !messages.length && (
            <div className="chat-bubble system">
              Aún no hay mensajes. Escribe para coordinar la entrega.
            </div>
          )}
          {messages.map((m) => {
            const mine = m.senderId === currentUserId;
            return (
              <div
                key={m.id}
                className={`chat-bubble ${mine ? "mine" : "other"}`}
                title={formatTime(m.createdAt)}
              >
                {!mine && <div className="chat-sender">{m.senderName}</div>}
                <div>{m.body}</div>
                <div className="chat-time">{formatTime(m.createdAt)}</div>
              </div>
            );
          })}
        </div>

        {error && <p className="error chat-error">{error}</p>}

        <form className="chat-compose" onSubmit={handleSend}>
          <input
            type="text"
            placeholder="Escribe un mensaje..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={2000}
            disabled={sending}
            autoFocus
          />
          <button type="submit" disabled={sending || !text.trim()}>
            {sending ? "..." : "Enviar"}
          </button>
        </form>
      </div>
    </div>
  );
}
