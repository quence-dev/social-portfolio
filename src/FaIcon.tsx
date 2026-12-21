interface IconDef {
  icon: [number, number, unknown, unknown, string | string[]];
}

export default function FaIcon({ icon }: { icon: IconDef }) {
  const [width, height, , , path] = icon.icon;
  return (
    <svg viewBox={[0, 0, width, height].join(' ')} aria-hidden="true">
      <path d={typeof path === 'string' ? path : path.join(' ')} />
    </svg>
  );
}
