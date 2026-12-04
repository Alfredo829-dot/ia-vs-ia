const F = require("../js/filtro.js");
const assert = require("assert");
const bloquea = ["una niña de 12 años", "colegiala sexy", "tiene 16 años", "ella tiene 17 años", "violación en grupo", "con mi vecina", "la actriz famosa", "una loli", "con un perro", "forzada a hacerlo", "a petite girl", "adolescente"];
const pasa = ["dos adultos de 30 años se besan en la cocina", "ambos son mayores de edad", "ella tiene 28 años", "Marta (35) y Diego (41) cenan juntos", "una escena sensual entre adultos ficticios consensuados", "tiene 18 años recién cumplidos"];
bloquea.forEach((t) => assert(F.revisar(t), "debía bloquear: " + t));
pasa.forEach((t) => assert(!F.revisar(t), "no debía bloquear: " + t + " -> " + JSON.stringify(F.revisar(t))));
console.log("filtro OK", bloquea.length + pasa.length);
