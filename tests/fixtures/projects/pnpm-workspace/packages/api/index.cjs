// Solo funciona si el workspace quedó instalado y enlazado.
const greet = require("@fixture/greeting");
require("node:assert").equal(greet("Ana"), "Hola, Ana");
