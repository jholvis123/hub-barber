import { describe, expect, it } from "vitest";
import { decodificarPolilinea, distancia, rumbo, textoDistancia, textoDuracion, ubicarEnRuta } from "../../src/paginas/como-llegar/geo";
import { armarRuta, pasoActual } from "../../src/paginas/como-llegar/rutas";

describe("geo", () => {
  it("decodifica la polilínea de ejemplo de Google", () => {
    expect(decodificarPolilinea("_p~iF~ps|U_ulLnnqC_mqNvxq`@")).toEqual([
      { lat: 38.5, lng: -120.2 },
      { lat: 40.7, lng: -120.95 },
      { lat: 43.252, lng: -126.453 },
    ]);
  });

  it("mide distancias y rumbos", () => {
    // Un minuto de latitud ≈ 1852 m.
    expect(distancia({ lat: 0, lng: 0 }, { lat: 1 / 60, lng: 0 })).toBeCloseTo(1853, -1);
    expect(rumbo({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(0);
    expect(rumbo({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeCloseTo(90);
  });

  it("ubica al cliente sobre la ruta y mide lo que falta", () => {
    // Una L: 0.002° al norte y luego 0.002° al este (unos 222 + 212 m en Cochabamba).
    const puntos = [
      { lat: -17.4, lng: -66.16 },
      { lat: -17.398, lng: -66.16 },
      { lat: -17.398, lng: -66.158 },
    ];
    const total = distancia(puntos[0]!, puntos[1]!) + distancia(puntos[1]!, puntos[2]!);
    expect(ubicarEnRuta(puntos, puntos[0]!).restante).toBeCloseTo(total, 0);

    // A mitad del primer tramo, 20 m al oeste: se proyecta sobre la ruta.
    const enCamino = ubicarEnRuta(puntos, { lat: -17.399, lng: -66.16019 });
    expect(enCamino.tramo).toBe(0);
    expect(enCamino.desvio).toBeGreaterThan(15);
    expect(enCamino.desvio).toBeLessThan(25);
    expect(enCamino.restante).toBeCloseTo(total - distancia(puntos[0]!, puntos[1]!) / 2, -1);

    expect(ubicarEnRuta(puntos, puntos[2]!).restante).toBeCloseTo(0, 0);
  });

  it("escribe distancias y tiempos como en la app", () => {
    expect(textoDistancia(347)).toBe("350 m");
    expect(textoDistancia(2)).toBe("10 m");
    expect(textoDistancia(1234)).toBe("1,2 km");
    expect(textoDuracion(20)).toBe("1 min");
    expect(textoDuracion(554)).toBe("9 min");
    expect(textoDuracion(3900)).toBe("1 h 05 min");
  });
});

describe("rutas", () => {
  const ruta = armarRuta("WALK", {
    distanceMeters: 434,
    duration: "320s",
    polyline: { encodedPolyline: "_p~iF~ps|U_ulLnnqC_mqNvxq`@" },
    legs: [
      {
        steps: [
          { navigationInstruction: { maneuver: "DEPART", instructions: "Dirígete al norte" }, endLocation: { latLng: { latitude: 40.7, longitude: -120.95 } } },
          { navigationInstruction: { maneuver: "TURN_LEFT", instructions: "Gira a la izquierda\nEl destino está a la derecha" }, endLocation: { latLng: { latitude: 43.252, longitude: -126.453 } } },
        ],
      },
    ],
  });

  it("arma la ruta con duración en segundos y dónde termina cada paso", () => {
    expect(ruta.duracion).toBe(320);
    expect(ruta.pasos.map((p) => [p.maniobra, p.indiceFin])).toEqual([
      ["DEPART", 1],
      ["TURN_LEFT", 2],
    ]);
  });

  it("separa la segunda línea de la indicación", () => {
    expect(ruta.pasos[1]).toMatchObject({ instruccion: "Gira a la izquierda", detalle: "El destino está a la derecha" });
    expect(ruta.pasos[0]!.detalle).toBeNull();
  });

  it("el paso actual es el primero que aún no termina", () => {
    expect(pasoActual(ruta, 0)).toBe(0);
    expect(pasoActual(ruta, 1)).toBe(1);
    expect(pasoActual(ruta, 5)).toBe(1);
  });
});
