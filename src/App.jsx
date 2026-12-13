import { useEffect, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { api } from "./api";
import { useAuth } from "./auth";
import Catalog from "./pages/Catalog";
import Login from "./pages/Login";
import MyProducts from "./pages/MyProducts";
import ProductDetail from "./pages/ProductDetail";
import Requests from "./pages/Requests";
import { ToastProvider } from "./toast";

const roleLabel = {
  producer: "Productor",
  consumer: "Consumidor",
};

function Shell({ children }) {
  const { user, token, logout } = useAuth();
  const location = useLocation();
  const [attentionCount, setAttentionCount] = useState(0);

  useEffect(() => {
    if (!user || !token) {
      setAttentionCount(0);
      return undefined;
    }

    let cancelled = false;

    async function refreshAttention() {
      try {
        const [items, unread] = await Promise.all([
          api("/api/me/requests", { token, timeoutMs: 12000 }),
          api("/api/me/chat-unread", { token, timeoutMs: 10000 }).catch(() => ({
            byRequest: {},
          })),
        ]);
        if (cancelled) return;

        // Contar solicitudes distintas que requieren atención
        // (no sumar pendiente + chat del mismo pedido)
        const ids = new Set();
        for (const r of items) {
          const status = r.status === "accepted" ? "pending_delivery" : r.status;
          const needsAction =
            user.role === "producer"
              ? status === "pending"
              : ["pending_delivery", "shipped"].includes(status);
          if (needsAction) ids.add(r.id);
        }
        for (const id of Object.keys(unread.byRequest || {})) {
          ids.add(Number(id));
        }
        setAttentionCount(ids.size);
      } catch {
        if (!cancelled) setAttentionCount(0);
      }
    }

    refreshAttention();
    const timer = window.setInterval(refreshAttention, 12000);
    window.addEventListener("focus", refreshAttention);
    window.addEventListener("agrimarket:requests-changed", refreshAttention);
    window.addEventListener("agrimarket:chat-changed", refreshAttention);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshAttention);
      window.removeEventListener("agrimarket:requests-changed", refreshAttention);
      window.removeEventListener("agrimarket:chat-changed", refreshAttention);
    };
  }, [user, token, location.pathname]);

  const badgeLabel = attentionCount > 9 ? "9+" : String(attentionCount);

  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          AgriMarket
        </Link>
        <nav>
          <Link to="/">Catálogo</Link>
          {user?.role === "producer" && <Link to="/mis-productos">Mis productos</Link>}
          {user && (
            <Link to="/solicitudes" className="nav-with-badge">
              Solicitudes
              {attentionCount > 0 && (
                <span
                  className="notif-badge"
                  aria-label={`${attentionCount} solicitudes por atender`}
                >
                  {badgeLabel}
                </span>
              )}
            </Link>
          )}
          {!user && <Link to="/login">Entrar</Link>}
          {user && (
            <>
              <span className={`role-badge role-${user.role}`}>
                {roleLabel[user.role]}
              </span>
              <button type="button" className="linkish" onClick={logout}>
                Salir · {user.name.split(" ")[0]}
              </button>
            </>
          )}
        </nav>
      </header>
      <main>{children}</main>
      <footer className="site-footer">
        <strong>AgriMarket</strong>
        <span>MVP académico · Conecta productores locales con consumidores</span>
      </footer>
    </div>
  );
}

function Private({ roles, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <ToastProvider>
      <Shell>
        <Routes>
          <Route path="/" element={<Catalog />} />
          <Route path="/login" element={<Login />} />
          <Route path="/productos/:id" element={<ProductDetail />} />
          <Route
            path="/mis-productos"
            element={
              <Private roles={["producer"]}>
                <MyProducts />
              </Private>
            }
          />
          <Route
            path="/solicitudes"
            element={
              <Private>
                <Requests />
              </Private>
            }
          />
        </Routes>
      </Shell>
    </ToastProvider>
  );
}
