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
        { name: "Si parte",            seconds: 44, turdRate: 0.0260, hitPush: 0.21, capsulePull: 0.25, rowGap: 33.5, weights: { one: 1, two: 5, three: 3, truck: 2, works: 1, oil: 0 }, capsuleEvery: 120, risky: 0.42, threatRate: 0.22 },
        { name: "Ora di punta",        seconds: 48, turdRate: 0.0268, hitPush: 0.22, capsulePull: 0.25, rowGap: 32.5, weights: { one: 1, two: 4, three: 3, truck: 2, works: 1, oil: 0 }, capsuleEvery: 118, risky: 0.48, threatRate: 0.28 },
        { name: "Lavori in corso",     seconds: 52, turdRate: 0.0273, hitPush: 0.22, capsulePull: 0.25, rowGap: 32.0, weights: { one: 1, two: 4, three: 3, truck: 2, works: 2, oil: 0 }, capsuleEvery: 115, risky: 0.54, threatRate: 0.33 },
        { name: "Traffico in centro",  seconds: 56, turdRate: 0.0278, hitPush: 0.23, capsulePull: 0.25, rowGap: 31.6, weights: { one: 1, two: 4, three: 4, truck: 2, works: 2, oil: 0 }, capsuleEvery: 112, risky: 0.58, threatRate: 0.37 },
        { name: "Corsa finale",        seconds: 60, turdRate: 0.0282, hitPush: 0.23, capsulePull: 0.26, rowGap: 31.2, weights: { one: 0, two: 4, three: 4, truck: 3, works: 2, oil: 0 }, capsuleEvery: 110, risky: 0.62, threatRate: 0.41 }
      ]
    },
    {
      id: "costa", name: "Mondo 2 · Costa di notte", sub: "Litoranea sul mare, al buio", theme: "coast",
      levels: [
        { name: "Lungomare",           seconds: 56, turdRate: 0.0276, hitPush: 0.23, capsulePull: 0.26, rowGap: 31.8, weights: { one: 1, two: 4, three: 3, truck: 2, works: 1, oil: 1 }, capsuleEvery: 110, risky: 0.56, threatRate: 0.36 },
        { name: "Camion e pullman",    seconds: 60, turdRate: 0.0280, hitPush: 0.23, capsulePull: 0.26, rowGap: 31.4, weights: { one: 1, two: 4, three: 3, truck: 3, works: 1, oil: 1 }, capsuleEvery: 108, risky: 0.60, threatRate: 0.40 },
        { name: "Macchie d'olio",      seconds: 64, turdRate: 0.0284, hitPush: 0.24, capsulePull: 0.26, rowGap: 31.0, weights: { one: 1, two: 3, three: 4, truck: 3, works: 2, oil: 2 }, capsuleEvery: 106, risky: 0.64, threatRate: 0.44 },
        { name: "Temporale",           seconds: 68, turdRate: 0.0287, hitPush: 0.24, capsulePull: 0.26, rowGap: 30.8, weights: { one: 0, two: 3, three: 4, truck: 3, works: 2, oil: 2 }, capsuleEvery: 104, risky: 0.66, threatRate: 0.47 },
        { name: "Ultimo chilometro",   seconds: 72, turdRate: 0.0295, hitPush: 0.25, capsulePull: 0.27, rowGap: 30.2, weights: { one: 0, two: 3, three: 4, truck: 3, works: 2, oil: 2 }, capsuleEvery: 102, risky: 0.68, threatRate: 0.50 }
      ]
    }
  ]
};
