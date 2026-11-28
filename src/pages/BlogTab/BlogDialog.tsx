import { useLayoutEffect, useRef, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";

export function BlogDialog({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="blog-dialog" aria-labelledby="detail-title"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <motion.div className="blog-sheet" initial={{ opacity: 0, scale: reduced ? 1 : 0.965 }}
        animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: reduced ? 1 : 0.985 }}
        transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 31, mass: 0.65, opacity: { duration: 0.12 } }}>
        <button autoFocus className="blog-dismiss" aria-label="关闭文章" onClick={onClose}><X size={19} /></button>
        <div className="blog-sheet-scroll">{children}</div>
      </motion.div>
    </dialog>
  );
}
