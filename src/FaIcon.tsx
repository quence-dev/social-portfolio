interface IconDef {
  icon: [number, number, unknown, unknown, string | string[]];
}

export default function FaIcon({ icon, label }: { icon: IconDef; label?: string }) {
  const [width, height, , , path] = icon.icon;
  return (
    <svg viewBox={[0, 0, width, height].join(' ')} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <path d={typeof path === 'string' ? path : path.join(' ')} />
    </svg>
  );
}
