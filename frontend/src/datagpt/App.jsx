import {AuthForm} from "./components/AuthForm.jsx";
import {AuthProvider, useAuth} from "./context/AuthContext.jsx";

function AppShell(){
  const {user, isAuthenticated, loading, logout} = useAuth();
  
  if(loading){
    return(
      <main className="app-loading">
        <p>Restoring Session...</p>
      </main>
    );
  }

  if(!isAuthenticated){
    return <AuthForm/>
  }

  return(
    <main className="workspace">
      <header className="workspace-header">
        <div>
          <h1>
            <p>
              Signed in as <strong>{user.display_name}</strong>(@{user.username})
            </p>
          </h1>
        </div>
        <button type="button" onClick={logout}>Sign Out</button>
      </header>
      <section className="workspace-body">
        <p>Authentication verified. Ready for conversations and messages.</p>
      </section>
    </main>
  )
}

export default App(){
  return(
    <AuthProvider>
      <AppShell/>
    </AuthProvider>
  );
}