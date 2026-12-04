/* Llaves pre-cargadas cifradas (AES-GCM + PBKDF2). En el repo solo va el cifrado. */
const Llaves = {
  datos: null,
  enMemoria: null,

  b64(s) {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  },

  async cargar() {
    try {
      const r = await fetch("keys.enc.json", { cache: "no-store" });
      if (r.ok) this.datos = await r.json();
    } catch (e) { this.datos = null; }
    return !!this.datos;
  },

  async descifrar(password) {
    if (!this.datos) await this.cargar();
    const d = this.datos;
    if (!d || !d.ct || !d.salt || !d.iv) throw new Error("No hay llaves cifradas en el sitio");
    const enc = new TextEncoder();
    const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
    const clave = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: this.b64(d.salt), iterations: d.iter || 250000, hash: "SHA-256" },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"]
    );
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: this.b64(d.iv) }, clave, this.b64(d.ct));
    const j = JSON.parse(new TextDecoder().decode(pt));
    this.enMemoria = j;
    return j;
  }
};
