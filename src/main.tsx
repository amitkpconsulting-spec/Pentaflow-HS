import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Suppress benign ResizeObserver loop notifications emitted by @xyflow/react during rapid layout transitions
if (typeof window !== 'undefined') {
  const resizeObserverErrRe = /ResizeObserver loop (completed with undelivered notifications|limit exceeded)/i;
  window.addEventListener('error', (event) => {
    if (event.message && resizeObserverErrRe.test(event.message)) {
      event.stopImmediatePropagation();
      event.preventDefault();
    }
  });
}

createRoot(document.getElementById('root')!).render(<App />);
