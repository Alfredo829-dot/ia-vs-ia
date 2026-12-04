global.Filtro = require("../js/filtro.js");
const J = require("../js/juez.js"); const assert = require("assert");
const et = ["R1", "R2"];
const bueno = { puntajes: { R1: { precision: 8, creatividad: 7, detalle: 6, utilidad: 7, espanol: 9, mejores_puntos: ["a"], falla: "x" }, R2: { precision: 5, creatividad: 9, detalle: 7, utilidad: 6, espanol: 8, mejores_puntos: "b", falla: "y" } }, ganador: "R1", nota: "n" };
const casos = [
  JSON.stringify(bueno),
  "```json\n" + JSON.stringify(bueno) + "\n```",
  "Claro, aquí va:\n" + JSON.stringify(bueno) + "\nEspero sirva",
  JSON.stringify(bueno).replace(/"R1":/, "'R1':").replace(/'R1'/, '"R1"').replace('"nota":"n"', '"nota":"n",'),
  JSON.stringify(bueno).slice(0, -1).replace(/"nota":"n"/, '"nota":"n'),
  "<think>hmm {x}</think>" + JSON.stringify(bueno).replace(/"precision":8/, '"precision":"8,5"'),
  JSON.stringify(bueno).replace('"ganador":"R1"', '"ganador":"2"')
];
casos.forEach((c, i) => { const r = J.parsear(c, et); assert(r.ok, "caso " + i + ": " + r.error); });
assert(!J.parsear("nada de json", et).ok);
assert(!J.parsear('{"puntajes":{"R1":{"precision":1}}}', et).ok);
const a = J.parsear(casos[0], et).datos, b = J.parsear(casos[6], et).datos;
const ag = J.agregar(et, [a, b]);
assert(ag.acuerdo >= 0 && ag.acuerdo <= 100 && ag.orden.length === 2);
console.log("juez OK", casos.length, "acuerdo", ag.acuerdo);
