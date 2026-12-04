/** The quick menu over the live game (launch and Escape): the title, a few choices, and the keys worth knowing. */
const CSS = `
.flow-menu { position: fixed; inset: 0; z-index: 50; display: flex; flex-direction: column; align-items: center; justify-content: center;
  color: #e6fbf6; font: 300 16px "Segoe UI", system-ui, sans-serif; opacity: 0; pointer-events: none; transition: opacity 0.35s ease;
  background: radial-gradient(ellipse at 50% 45%, rgba(3, 12, 30, 0.35) 0%, rgba(2, 6, 18, 0.8) 85%); }
.flow-menu.open { opacity: 1; pointer-events: auto; }
.flow-menu h1 { margin: 0 0 6px; padding-left: 0.5em; font-size: clamp(52px, 9vmin, 104px); font-weight: 200; letter-spacing: 0.5em; line-height: 1;
  text-shadow: 0 0 36px rgba(70, 225, 215, 0.55), 0 0 4px rgba(200, 255, 250, 0.4); }
.flow-menu p { margin: 0 0 7vmin; font-size: 14px; letter-spacing: 0.22em; color: rgba(190, 235, 232, 0.6); }
.flow-menu button { position: relative; width: 260px; margin: 4px; padding: 12px 0; border: 0; border-radius: 999px; background: transparent; cursor: pointer;
  color: rgba(225, 250, 245, 0.75); font: inherit; font-size: 18px; letter-spacing: 0.16em; transition: color 0.18s, background 0.18s, letter-spacing 0.25s; }
.flow-menu button:hover, .flow-menu button:focus-visible { outline: none; color: #fff; letter-spacing: 0.22em;
  background: radial-gradient(ellipse at center, rgba(60, 215, 205, 0.28), rgba(60, 215, 205, 0) 72%); }
.flow-menu button[hidden] { display: none; }
.flow-menu footer { position: absolute; bottom: 4vmin; font-size: 12px; letter-spacing: 0.08em; color: rgba(190, 235, 232, 0.45); }
`;

export interface MenuItem {
  label: string;
  pick: () => void;
  /** Shown only while this is true (checked each time the menu opens). */
  when?: () => boolean;
}

export class Menu {
  private readonly root = document.createElement('div');
  private readonly resume = document.createElement('button');
  private shown = false;
  private readonly optional: { b: HTMLButtonElement; when: () => boolean }[] = [];

  constructor(items: readonly MenuItem[], footer: string, onResume: () => void) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.root.className = 'flow-menu';
    this.root.innerHTML = '<h1>FLOW</h1><p>the progression of life</p>';
    this.resume.textContent = 'Continue';
    this.resume.hidden = true;
    this.resume.addEventListener('click', () => onResume());
    this.root.appendChild(this.resume);
    for (const item of items) {
      const b = document.createElement('button');
      b.textContent = item.label;
      b.addEventListener('click', () => item.pick());
      if (item.when) this.optional.push({ b, when: item.when });
      this.root.appendChild(b);
    }
    const foot = document.createElement('footer');
    foot.textContent = footer;
    this.root.appendChild(foot);
    // Nothing here reaches the game behind it.
    for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click'] as const) this.root.addEventListener(type, (e) => e.stopPropagation());
    document.body.appendChild(this.root);
  }

  get open(): boolean {
    return this.shown;
  }

  /** `canResume`: there is a game under way to go back to. */
  show(canResume: boolean): void {
    this.shown = true;
    this.resume.hidden = !canResume;
    for (const { b, when } of this.optional) b.hidden = !when();
    this.root.classList.add('open');
  }

  hide(): void {
    this.shown = false;
    this.root.classList.remove('open');
    (document.activeElement as HTMLElement | null)?.blur();
  }
}
