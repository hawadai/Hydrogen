import { domAnimation, LazyMotion, MotionConfig } from 'framer-motion';
import { Component, type ReactNode } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ErrorState } from './components/ui/feedback';
import { SoftGlow } from './components/landing/GlassLight';
import { AppProvider, useApp } from './context/AppContext';
import i18n from './locales';
import { Launcher } from './components/assistant/Launcher';
import { AppRoutes } from './routes';

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <ErrorState message={i18n.t('errors.render')} onRetry={() => window.location.reload()} /> : this.props.children;
  }
}

function Background() {
  if (useApp().back === 'glow') return <SoftGlow />;
  return (
    <div aria-hidden className="mesh backdrop">
      <div className="ribs" />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      {/* `m` parts with only what this site uses: no dragging or layout animation. `strict` catches a stray `motion`. */}
      <LazyMotion features={domAnimation} strict>
        <MotionConfig reducedMotion="user">
          <AppProvider>
            <Background />
            <BrowserRouter>
              <AppRoutes />
              <Launcher />
            </BrowserRouter>
          </AppProvider>
        </MotionConfig>
      </LazyMotion>
    </ErrorBoundary>
  );
}
