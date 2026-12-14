import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import './styles.css';
class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <div className="loading"><p>Не удалось открыть данные приложения.</p><button className="button" onClick={() => location.reload()}>Попробовать снова</button></div>;
    return this.props.children;
  }
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><ErrorBoundary><App /></ErrorBoundary></React.StrictMode>);
