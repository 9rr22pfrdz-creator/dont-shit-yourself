// Dati dei mondi e dei livelli. Per aggiungere un mondo basta aggiungere un oggetto a "worlds".
// speed: la velocità della macchina è FISSA (uguale in tutti i livelli).
// seconds: durata del livello = distanza / velocità.
// turdRate: avanzamento della cacca al secondo (1 = tutto il percorso fino all'uscita).
// hitPush: quanto avanza la cacca a ogni urto. capsulePull: quanto torna indietro con una capsula.
// rowGap: metri tra una fila di traffico e l'altra (più basso = più traffico).
// weights: probabilità dei tipi di fila. capsuleEvery: metri tra una capsula e l'altra. risky: quota di capsule "dietro" un veicolo.
window.DSY_LEVELS = {
  speed: 30,          // m/s = 108 km/h, fissa
  trafficSpeed: 13,   // m/s, il traffico va più piano del giocatore
  lanes: 4,
  startTurd: 0.12,
  worlds: [
    {
      id: "citta", name: "Mondo 1 · Città", sub: "Periferia e centro, di giorno", theme: "city",
      levels: [
        { name: "Si parte",            seconds: 45, turdRate: 0.0210, hitPush: 0.10, capsulePull: 0.24, rowGap: 64, weights: { one: 5, two: 4, three: 0, truck: 1, works: 0, oil: 0 }, capsuleEvery: 120, risky: 0.25 },
        { name: "Ora di punta",        seconds: 50, turdRate: 0.0225, hitPush: 0.11, capsulePull: 0.24, rowGap: 58, weights: { one: 4, two: 5, three: 1, truck: 1, works: 0, oil: 0 }, capsuleEvery: 120, risky: 0.35 },
        { name: "Lavori in corso",     seconds: 55, turdRate: 0.0240, hitPush: 0.11, capsulePull: 0.24, rowGap: 54, weights: { one: 3, two: 5, three: 1, truck: 1, works: 2, oil: 0 }, capsuleEvery: 120, risky: 0.45 },
        { name: "Traffico in centro",  seconds: 62, turdRate: 0.0255, hitPush: 0.12, capsulePull: 0.24, rowGap: 50, weights: { one: 3, two: 5, three: 2, truck: 2, works: 2, oil: 0 }, capsuleEvery: 115, risky: 0.55 },
        { name: "Corsa finale",        seconds: 70, turdRate: 0.0260, hitPush: 0.12, capsulePull: 0.24, rowGap: 46, weights: { one: 2, two: 5, three: 3, truck: 2, works: 2, oil: 0 }, capsuleEvery: 115, risky: 0.60 }
      ]
    },
    {
      id: "costa", name: "Mondo 2 · Costa di notte", sub: "Litoranea sul mare, al buio", theme: "coast",
      levels: [
        { name: "Lungomare",           seconds: 62, turdRate: 0.0260, hitPush: 0.12, capsulePull: 0.24, rowGap: 50, weights: { one: 3, two: 5, three: 1, truck: 1, works: 1, oil: 1 }, capsuleEvery: 115, risky: 0.50 },
        { name: "Camion e pullman",    seconds: 70, turdRate: 0.0275, hitPush: 0.13, capsulePull: 0.24, rowGap: 47, weights: { one: 2, two: 5, three: 2, truck: 3, works: 1, oil: 1 }, capsuleEvery: 115, risky: 0.55 },
        { name: "Macchie d'olio",      seconds: 78, turdRate: 0.0272, hitPush: 0.13, capsulePull: 0.24, rowGap: 44, weights: { one: 2, two: 4, three: 2, truck: 2, works: 2, oil: 3 }, capsuleEvery: 110, risky: 0.60 },
        { name: "Temporale",           seconds: 86, turdRate: 0.0270, hitPush: 0.14, capsulePull: 0.24, rowGap: 42, weights: { one: 2, two: 4, three: 3, truck: 2, works: 2, oil: 3 }, capsuleEvery: 110, risky: 0.65 },
        { name: "Ultimo chilometro",   seconds: 95, turdRate: 0.0276, hitPush: 0.14, capsulePull: 0.24, rowGap: 40, weights: { one: 1, two: 4, three: 3, truck: 3, works: 2, oil: 3 }, capsuleEvery: 110, risky: 0.70 }
      ]
    }
  ]
};
