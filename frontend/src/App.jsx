import { AuthForm } from "./components/AuthForm.jsx";
import { ChatWorkspace } from "./components/ChatWorkspace.jsx";
import { AuthProvider, useAuth } from "./context/AuthContext.jsx";

function AppShell() {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <main className="app-loading">
        <p>Restoring Session...</p>
      </main>
    );
  }

  return isAuthenticated ? <ChatWorkspace /> : <AuthForm />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}