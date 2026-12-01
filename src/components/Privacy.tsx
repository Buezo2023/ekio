import { BOOK } from '../data/book';
import { Button, Modal } from './ui';

/** How the app handles personal data. Plain facts about this build; legal terms are the institution's to add. */
export function PrivacyContent() {
  return (
    <div className="privacy">
      <section>
        <h3>Qué se guarda y dónde</h3>
        <p>
          Tu progreso (XP, unidades, palabras para repasar, ajustes) y los datos que escribas (nombre, cohorte, instructor, código de
          acceso) se guardan en el almacenamiento local de este navegador. Si activas tu acceso con una cuenta conectada a WCAHub,
          WCAHub recibe el código para validarlo y una copia del avance, como tu XP, unidades y número de sesiones. Tus grabaciones
          largas del Voice Lab y del diagnóstico se guardan en la base de datos local del navegador.
        </p>
      </section>
      <section>
        <h3>Análisis de voz</h3>
        <p>
          Cuando grabas en el Laboratorio, el Karaoke o un ejercicio de pronunciación, el audio se envía a Vercel AI Gateway, que lo
          transcribe con ElevenLabs Scribe para comparar lo que dijiste con el modelo. Solo se usa para devolverte una puntuación y
          una pista de mejora; ekio no almacena ese audio en el servidor. No hay autoevaluación: la app te muestra lo que el sistema
          entendió. Si no quieres enviar tu voz, no uses esas actividades.
        </p>
      </section>
      <section>
        <h3>Tus grabaciones</h3>
        <p>
          Las tomas cortas de pronunciación se envían temporalmente para transcribirlas y no se guardan en el servidor. Las
          grabaciones largas del Voice Lab sirven como evidencia de tu progreso y solo salen de tu dispositivo si tú las descargas o
          exportas para compartirlas con tu instructor. {BOOK.institution} no las publicará sin tu autorización por escrito.
        </p>
      </section>
      <section>
        <h3>Lo que no hacemos</h3>
        <p>Sin anuncios, sin analítica, sin rastreadores y sin cookies. Las fuentes, las imágenes y los audios se sirven desde este mismo sitio.</p>
      </section>
      <section>
        <h3>Cómo borrar o conservar tus datos</h3>
        <p>
          Ajustes → Zona de reinicio borra tu progreso y tus grabaciones de este dispositivo. También puedes borrar los datos del sitio
          desde la configuración del navegador. Si limpias el navegador, cambias de dispositivo o desinstalas la app, los datos se
          pierden: descarga antes una copia desde Ajustes → Datos.
        </p>
      </section>
      <section>
        <h3>Edad</h3>
        <p>La app está pensada para personas de 18 años o más. Los menores necesitan autorización de su madre, padre o tutor legal.</p>
      </section>
      <section>
        <h3>Contacto</h3>
        <p>
          World Connect Academy · {BOOK.website}
        </p>
      </section>
    </div>
  );
}

export function PrivacyModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Privacidad y datos"
      eyebrow={BOOK.program}
      size="md"
      footer={
        <div className="modal-actions">
          <span />
          <Button variant="primary" onClick={onClose}>
            Entendido
          </Button>
        </div>
      }
    >
      <PrivacyContent />
    </Modal>
  );
}
