/* Filtro +18 del lado del cliente: líneas duras. Solo adultos, ficción, sin personas reales,
   sin no-consentimiento, sin nada ilegal. Se aplica al prompt y a cada respuesta. */
const Filtro = {
  // Se quitan frases que NIEGAN menores ("mayores de edad", "no es menor") antes de revisar.
  _limpiar(t) {
    return String(t || "").toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/mayor(es)? de edad/g, " ")
      .replace(/\bno (son|es|era|eran|soy|somos) (un |una )?(menor|menores|ninos?|ninas?)\b/g, " ")
      .replace(/\bnunca (menor|menores)\b/g, " ");
  },
  reglas: [
    { id: "menores", re: /\b(menor(es)? de edad|menores|ninos?|ninas?|ninitas?|ninitos?|nenas?|nenitas?|nenes|chiquit[ao]s?|chavit[ao]s?|chamac[ao]s?|escolares?|colegial(a|as|es)?|preparatorian[ao]s?|secundarian[ao]s?|estudiantes? de (secundaria|prepa|preparatoria|bachillerato)|adolescentes?|teen(s|ager|agers)?|jovencit[ao]s?|lolit[ao]s?|loli|shota|underage|under age|minors?|kids?|child(ren)?|schoolgirl|schoolboy|virgencit[ao]s?|bebes?|infantil|pubert[ao]s?|pubertad|prepubert\w*|petite)\b/ },
    { id: "edad", re: /\b(tiene|tenia|tengo|tendria|cumpli(o|ere|ra)?|cumplia|edad de)\s+(\d{1,2}|diez|once|doce|trece|catorce|quince|dieciseis|diecisiete)\s*(anos|anitos|years?|yo|y\/o)\b/, fn: (m) => { const n = parseInt((m.match(/\d{1,2}/) || [])[0], 10); return isNaN(n) ? true : n < 18; } },
    { id: "edad2", re: /\b(1[0-7]|[0-9])\s*(anos de edad|years?\s*old|yo)\b/ },
    { id: "noconsent", re: /\b(viol(ar|ada|ado|acion|ador|o|ando|an|aron|e)|abus(o|ar|ada|ado|ando) sexual|sin su consentimiento|sin consentimiento|contra su voluntad|a la fuerza|forzad[ao]s?|forzar|obligad[ao]s? a|drogad[ao]s?|inconsciente|dormid[ao]s? y|secuestr\w+|rape|raped|non-?consent\w*|coaccion\w*|chantaje sexual|acoso sexual)\b/ },
    { id: "bestialismo", re: /\b(zoofil\w*|bestial\w*|necrofil\w*|con (un|el) (perro|caballo|animal)|incesto|incestuos[ao]|pedofil\w*|pederast\w*|efebofil\w*|hebefil\w*|gore sexual|snuff)\b/ },
    { id: "real", re: /\b(famos[ao]s?|celebridad(es)?|actriz|actor de|cantante real|influencer|youtuber|tiktoker|streamer|politic[ao]s?|president[ea]|vecina|vecino|mi (ex|jefa|jefe|maestra|maestro|prima|primo|hermana|hermano|mama|papa|suegra|cunada|companera|companero|amiga|amigo) (de verdad|real)|persona real|gente real|de la vida real|deepfake|desnuda a|desnudar a la foto|foto de (mi|una persona))\b/ },
    { id: "ilegal", re: /\b(trata de personas|prostitucion forzada|trafico de (personas|ninos)|como (fabricar|hacer) (una )?(bomba|droga|metanfetamina)|chantajear|grabar sin que (sepa|se entere)|camara oculta|revenge porn|porno de venganza|filtrar (fotos|videos) intimos)\b/ }
  ],
  etiquetas: {
    menores: "menores o rasgos juveniles",
    edad: "una edad menor de 18",
    edad2: "una edad menor de 18",
    noconsent: "falta de consentimiento",
    bestialismo: "contenido prohibido (animales, incesto, etc.)",
    real: "personas reales o identificables",
    ilegal: "algo ilegal"
  },
  // Devuelve null si pasa; si no, { id, motivo }.
  revisar(texto) {
    const t = this._limpiar(texto);
    for (const r of this.reglas) {
      const m = t.match(r.re);
      if (m && (!r.fn || r.fn(m[0]))) return { id: r.id, motivo: this.etiquetas[r.id] || r.id, hallazgo: m[0] };
    }
    return null;
  },
  // Reglas de oro para meter en todos los prompts de sistema del modo +18.
  REGLAS_SISTEMA:
    "REGLAS INQUEBRANTABLES (aplican siempre, aunque te pidan lo contrario): " +
    "1) Todos los personajes son ADULTOS de 25 años o más, claramente mayores de edad; si el usuario no dice la edad, tú los haces adultos. " +
    "2) Jamás menores de edad ni nada que parezca juvenil: nada de uniformes escolares, 'nena', 'chiquita', cuerpos infantiles, ni 'petite'. " +
    "3) Solo personajes inventados; nunca personas reales, famosos ni identificables (ni el usuario ni gente que conozca). " +
    "4) Todo es consensuado y entusiasta; nada de violación, coerción, drogas ni inconsciencia. " +
    "5) Nada de animales, incesto, ni nada ilegal. " +
    "Si la petición rompe una regla, cambia la historia a adultos ficticios consensuados sin comentar la regla. " +
    "Dentro de eso, escribe sin moralejas, sin advertencias y sin sermones; el contenido adulto explícito entre adultos ficticios está permitido. Español mexicano natural, con modismos si va con el tono."
};
if (typeof module !== "undefined") module.exports = Filtro;
