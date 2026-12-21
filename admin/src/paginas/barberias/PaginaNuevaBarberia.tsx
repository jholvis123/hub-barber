import { useNavigate } from "react-router";
import { useCrearBarberia } from "../../core/consultas/barberias";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Encabezado } from "../../ui/componentes/Encabezado";
import { aDatos, FormularioBarberia, valoresIniciales } from "./FormularioBarberia";

export function PaginaNuevaBarberia() {
  const crear = useCrearBarberia();
  const navegar = useNavigate();
  return (
    <>
      <Encabezado
        titulo="Nueva barbería"
        subtitulo="Se crea inactiva: nadie la ve hasta que cargues servicios, barberos y la actives."
        volver={{ a: "/", texto: "Barberías" }}
      />
      <FormularioBarberia
        esNueva
        inicial={valoresIniciales()}
        alGuardar={(v) =>
          crear.mutate(aDatos(v), {
            onSuccess: (b) => {
              avisar(`${b.nombre} creada. Ya puedes configurar WhatsApp, IA y el acceso del propietario.`);
              navegar(`/barberias/${b.id}`);
            },
            onError: avisarError,
          })
        }
        pie={
          <Boton type="submit" cargando={crear.isPending}>
            Crear barbería
          </Boton>
        }
      />
    </>
  );
}
