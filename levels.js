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
        { name: "Si parte",            seconds: 44, turdRate: 0.0277, hitPush: 0.24, capsulePull: 0.25, rowGap: 26.7, weights: { one: 0, two: 3, three: 5, truck: 2, works: 1, oil: 0 }, capsuleEvery: 120, risky: 0.45, threatRate: 0.25 },
        { name: "Ora di punta",        seconds: 48, turdRate: 0.0279, hitPush: 0.24, capsulePull: 0.25, rowGap: 26.6, weights: { one: 0, two: 3, three: 5, truck: 2, works: 1, oil: 0 }, capsuleEvery: 118, risky: 0.48, threatRate: 0.28 },
        { name: "Lavori in corso",     seconds: 52, turdRate: 0.0281, hitPush: 0.24, capsulePull: 0.25, rowGap: 26.5, weights: { one: 0, two: 3, three: 5, truck: 2, works: 2, oil: 0 }, capsuleEvery: 116, risky: 0.51, threatRate: 0.31 },
        { name: "Traffico in centro",  seconds: 56, turdRate: 0.0283, hitPush: 0.24, capsulePull: 0.25, rowGap: 26.4, weights: { one: 0, two: 3, three: 5, truck: 2, works: 2, oil: 0 }, capsuleEvery: 114, risky: 0.53, threatRate: 0.34 },
        { name: "Corsa finale",        seconds: 60, turdRate: 0.0285, hitPush: 0.24, capsulePull: 0.25, rowGap: 26.3, weights: { one: 0, two: 3, three: 5, truck: 3, works: 2, oil: 0 }, capsuleEvery: 112, risky: 0.55, threatRate: 0.36 }
      ]
    },
    {
      id: "costa", name: "Mondo 2 · Costa di notte", sub: "Litoranea sul mare, al buio", theme: "coast",
      levels: [
        { name: "Lungomare",           seconds: 60, turdRate: 0.0287, hitPush: 0.24, capsulePull: 0.25, rowGap: 26.2, weights: { one: 0, two: 2, three: 6, truck: 2, works: 1, oil: 1 }, capsuleEvery: 112, risky: 0.57, threatRate: 0.39 },
        { name: "Camion e pullman",    seconds: 63, turdRate: 0.0290, hitPush: 0.25, capsulePull: 0.25, rowGap: 26.0, weights: { one: 0, two: 2, three: 6, truck: 3, works: 1, oil: 1 }, capsuleEvery: 111, risky: 0.59, threatRate: 0.42 },
        { name: "Macchie d'olio",      seconds: 66, turdRate: 0.0291, hitPush: 0.25, capsulePull: 0.25, rowGap: 25.9, weights: { one: 0, two: 2, three: 6, truck: 3, works: 1, oil: 1 }, capsuleEvery: 109, risky: 0.61, threatRate: 0.44 },
        { name: "Temporale",           seconds: 69, turdRate: 0.0293, hitPush: 0.25, capsulePull: 0.25, rowGap: 25.8, weights: { one: 0, two: 2, three: 6, truck: 3, works: 2, oil: 1 }, capsuleEvery: 108, risky: 0.63, threatRate: 0.47 },
        { name: "Ultimo chilometro",   seconds: 72, turdRate: 0.0295, hitPush: 0.26, capsulePull: 0.25, rowGap: 25.6, weights: { one: 0, two: 2, three: 6, truck: 3, works: 2, oil: 1 }, capsuleEvery: 107, risky: 0.65, threatRate: 0.50 }
      ]
    }
  ]
};
