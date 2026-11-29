import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { cn } from '../../lib/utils';

export function BackToTopButton({ hidden = false }: { hidden?: boolean }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onScroll = () => setVisible(window.scrollY > 420);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (hidden || !visible) return null;

  return (
    <button
      type="button"
      data-testid="back-to-top-btn"
      aria-label="Scroll back to top"
      onClick={() => {
        if (typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }}
      className={cn(
        'fixed bottom-24 right-4 lg:bottom-8 lg:right-8 z-30 w-10 h-10 rounded-full',
        'glass-hud-floating border border-white/15 text-[#F4F1EA] hover:text-white hover:bg-[#E11D48]',
        'flex items-center justify-center shadow-xl transition-all duration-200 cursor-pointer',
        'active:scale-[0.95] velcine-modal-in'
      )}
    >
      <ArrowUp size={16} />
    </button>
  );
}
