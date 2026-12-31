// Dati dei mondi e dei livelli.
// speed: la velocità della macchina è FISSA (uguale in tutti i livelli).
// laneWidth: 2.65 m -> corsie strette dove i veicoli riempiono la carreggiata.
// seconds: durata del livello = distanza / velocità.
// turdRate: avanzamento della cacca al secondo (1 = uscita).
// hitPush: spinta a ogni urto. capsulePull: quanto torna indietro con una capsula.
// rowGap: metri tra una fila di traffico e l'altra.
window.DSY_LEVELS = {
  speed: 36,          // m/s = 130 km/h, velocità fissa frenetica
  trafficSpeed: 15.5, // m/s, il traffico va più piano del giocatore
  lanes: 4,
  laneWidth: 2.65,
  startTurd: 0.16,
  worlds: [
    {
      id: "citta", name: "Mondo 1 · Città", sub: "Periferia e centro, di giorno", theme: "city",
      levels: [
        { name: "Si parte",            seconds: 44, turdRate: 0.0303, hitPush: 0.25, capsulePull: 0.25, rowGap: 26.3, weights: { one: 0, two: 3, three: 5, truck: 2, works: 1, oil: 0 }, capsuleEvery: 120, risky: 0.45, threatRate: 0.25 },
        { name: "Ora di punta",        seconds: 48, turdRate: 0.0306, hitPush: 0.25, capsulePull: 0.25, rowGap: 26.2, weights: { one: 0, two: 3, three: 5, truck: 2, works: 1, oil: 0 }, capsuleEvery: 118, risky: 0.48, threatRate: 0.28 },
        { name: "Lavori in corso",     seconds: 52, turdRate: 0.0310, hitPush: 0.26, capsulePull: 0.25, rowGap: 26.0, weights: { one: 0, two: 3, three: 5, truck: 2, works: 2, oil: 0 }, capsuleEvery: 116, risky: 0.51, threatRate: 0.31 },
        { name: "Traffico in centro",  seconds: 56, turdRate: 0.0314, hitPush: 0.26, capsulePull: 0.25, rowGap: 25.9, weights: { one: 0, two: 3, three: 5, truck: 2, works: 2, oil: 0 }, capsuleEvery: 115, risky: 0.54, threatRate: 0.34 },
        { name: "Corsa finale",        seconds: 60, turdRate: 0.0318, hitPush: 0.26, capsulePull: 0.25, rowGap: 25.7, weights: { one: 0, two: 3, three: 5, truck: 3, works: 2, oil: 0 }, capsuleEvery: 114, risky: 0.56, threatRate: 0.37 }
      ]
    },
    {
      id: "costa", name: "Mondo 2 · Costa di notte", sub: "Litoranea sul mare, al buio", theme: "coast",
      levels: [
        { name: "Lungomare",           seconds: 60, turdRate: 0.0324, hitPush: 0.27, capsulePull: 0.25, rowGap: 25.4, weights: { one: 0, two: 2, three: 6, truck: 3, works: 1, oil: 1 }, capsuleEvery: 113, risky: 0.58, threatRate: 0.40 },
        { name: "Camion e pullman",    seconds: 63, turdRate: 0.0328, hitPush: 0.27, capsulePull: 0.25, rowGap: 25.3, weights: { one: 0, two: 2, three: 6, truck: 3, works: 1, oil: 1 }, capsuleEvery: 112, risky: 0.60, threatRate: 0.43 },
        { name: "Macchie d'olio",      seconds: 66, turdRate: 0.0332, hitPush: 0.27, capsulePull: 0.25, rowGap: 25.2, weights: { one: 0, two: 2, three: 6, truck: 3, works: 1, oil: 1 }, capsuleEvery: 111, risky: 0.62, threatRate: 0.46 },
        { name: "Temporale",           seconds: 69, turdRate: 0.0337, hitPush: 0.28, capsulePull: 0.25, rowGap: 25.0, weights: { one: 0, two: 2, three: 6, truck: 3, works: 2, oil: 1 }, capsuleEvery: 110, risky: 0.64, threatRate: 0.49 },
        { name: "Ultimo chilometro",   seconds: 72, turdRate: 0.0354, hitPush: 0.28, capsulePull: 0.25, rowGap: 24.8, weights: { one: 0, two: 2, three: 6, truck: 3, works: 2, oil: 1 }, capsuleEvery: 113, risky: 0.66, threatRate: 0.52 }
      ]
    }
  ]
};
