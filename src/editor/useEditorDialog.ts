import { useEffect, useRef } from 'react';

export default function useEditorDialog(saving: boolean) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => {
      element.close();
    };
  }, []);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (typeof element.closedBy === 'string') {
      element.closedBy = saving ? 'none' : 'any';
      return;
    }
    if (saving) return;

    // Older browsers send backdrop clicks to the dialog, including its padding.
    function outside(event: MouseEvent) {
      if (event.target !== element || !element) return false;
      const { left, top, right, bottom } = element.getBoundingClientRect();
      return event.clientX < left || event.clientX > right ||
        event.clientY < top || event.clientY > bottom;
    }
    let startedOutside = false;
    function start(event: PointerEvent) {
      startedOutside = outside(event);
    }
    function close(event: MouseEvent) {
      if (startedOutside && outside(event)) element?.close();
      startedOutside = false;
    }
    element.addEventListener('pointerdown', start);
    element.addEventListener('click', close);
    return () => {
      element.removeEventListener('pointerdown', start);
      element.removeEventListener('click', close);
    };
  }, [saving]);

  return dialog;
}
