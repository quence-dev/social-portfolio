import { thumbnailUrl } from './catalog';

const brands = [
  ['Apollo', 'apollo.svg'], ['ChatGPT', 'chatgpt.svg'], ['Claude', 'claude.svg'],
  ['CodeRabbit', 'coderabbit.svg'], ['Codex', 'codex.svg'], ['Granola', 'granola.svg'],
  ['JetBrains', 'jetbrains.svg'], ['Lovable', 'lovable.svg'], ['Megaport', 'megaport.svg'],
  ['MoonPay', 'MoonPay.svg'], ['Ramp', 'ramp.svg'], ['Rippling', 'rippling.svg'],
  ['Solana', 'solana.svg'], ['Twilio', 'Twilio.svg'], ['Webflow', 'webflow.svg'],
  ['Zapier', 'zapier.svg'], ['Zoom', 'zoom.svg'],
];

export function About() {
  return (
    <section className="about" aria-label="About Spencer Vilicic">
      <p>
        I&apos;m Spencer Vilicic, though many people know me as Quence. I&apos;m based in NYC
        {' '}
        and currently work as a writer/director, cinematographer, and editor. My background
        {' '}
        spans
        {' '}
        software engineering and film, and much of the work featured here sits between them:
        {' '}
        skits and short-form videos that use humor to examine the tech industry
        {' '}
        I previously worked in.
      </p>
      <blockquote className="about-quote">
        <p>“The AI B2B SaaS Cinematographer”</p>
        <cite>— Varun Rana</cite>
      </blockquote>
      <p>
        If you&apos;d like to work together, or just see more of my art, you can find me on
        {' '}
        Instagram at
        {' '}
        <a href="https://www.instagram.com/_quence_art/" target="_blank" rel="noreferrer">@_quence_art</a>.
      </p>
      <section className="brand-showcase" aria-label="Brands featured in sponsored content">
        <p>My work has appeared in sponsored content for</p>
        <div className="brand-marquee">
          <div className="brand-track">
            {[0, 1].map((copy) => (
              <div className="brand-group" key={copy} aria-hidden={copy === 1 ? true : undefined}>
                {brands.map(([name, file]) => (
                  <img key={file} src={thumbnailUrl(`/brands/${file}`)} alt={name} />
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>
    </section>
  );
}
