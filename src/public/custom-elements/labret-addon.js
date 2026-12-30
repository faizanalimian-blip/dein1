// Display only. The page passes a "data" attribute; the element reports the customer's changes.
// Custom element code cannot use Velo APIs.

const STYLES = `
  :host { display: block; width: 100%; font-family: inherit; color: var(--labret-color, #241d18); }
  .box { display: flex; flex-direction: column; gap: 12px; }
  label { display: block; font-size: 15px; margin-bottom: 6px; }
  select { width: 100%; min-height: 46px; padding: 0 12px; font: inherit; font-size: 16px;
    color: inherit; background: #fff; border: 1px solid currentColor; border-radius: 0; }
  .qty { display: flex; align-items: center; gap: 14px; }
  .qty button { width: 36px; height: 36px; border: 0; border-radius: 50%; background: #f2f2f2;
    font: inherit; font-size: 18px; color: inherit; cursor: pointer; }
  button:disabled, select:disabled { opacity: .5; cursor: default; }
  .price { font-size: 15px; }
  .message { font-size: 14px; color: var(--labret-error, #b3261e); }
  .message:empty, .price:empty { display: none; }
`;

class LabretAddon extends HTMLElement {
  static get observedAttributes() { return ['data']; }

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }

  connectedCallback() { this.render(); }
  attributeChangedCallback() { this.render(); }

  emit(detail) {
    this.dispatchEvent(new CustomEvent('labretchange', { detail, bubbles: true, composed: true }));
  }

  node(tag, props = {}, children = []) {
    const element = Object.assign(document.createElement(tag), props);
    children.forEach(child => element.appendChild(child));
    return element;
  }

  render() {
    let data = null;
    try { data = JSON.parse(this.getAttribute('data') || 'null'); } catch (e) { data = null; }

    const focused = this.shadowRoot.activeElement && this.shadowRoot.activeElement.id;
    this.shadowRoot.replaceChildren();
    if (!data) return;

    const box = this.node('div', { className: 'box' });

    data.fields.forEach((field, index) => {
      const id = `labret-field-${index}`;
      const select = this.node('select', { id, disabled: !!data.busy }, field.options.map(o =>
        this.node('option', { value: o.value, textContent: o.label, disabled: !!o.disabled })));
      select.value = field.value;
      select.addEventListener('change', () => this.emit(
        field.name ? { type: 'option', name: field.name, value: select.value }
          : { type: 'post', value: select.value }));
      box.appendChild(this.node('div', {}, [
        this.node('label', { htmlFor: id, textContent: field.label }), select
      ]));
    });

    if (data.quantity) {
      const { label, value, max } = data.quantity;
      const step = (text, next, disabled, id) => {
        const button = this.node('button', { type: 'button', id, textContent: text, disabled: disabled || !!data.busy });
        button.addEventListener('click', () => this.emit({ type: 'quantity', value: next }));
        return button;
      };
      box.appendChild(this.node('div', {}, [
        this.node('label', { textContent: label }),
        this.node('div', { className: 'qty' }, [
          step('−', value - 1, value <= 1, 'labret-minus'),
          this.node('span', { textContent: String(value) }),
          step('+', value + 1, value >= max, 'labret-plus')
        ])
      ]));
    }

    box.appendChild(this.node('div', { className: 'price', textContent: data.price }));
    const message = this.node('div', { className: 'message', textContent: data.message || data.note });
    message.setAttribute('role', 'alert');
    box.appendChild(message);

    this.shadowRoot.append(this.node('style', { textContent: STYLES }), box);
    if (focused) {
      const element = this.shadowRoot.getElementById(focused);
      if (element) element.focus();
    }
  }
}

customElements.define('labret-addon', LabretAddon);
