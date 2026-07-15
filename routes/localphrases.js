// ===== CONVENE BACKEND: routes/localphrases.js =====
// Local Phrases guide for the venue city (Barcelona — Spanish & Catalan). Returns
// a static, curated set of phrase groups (Greetings, Food, Directions,
// Emergencies); each phrase carries the English prompt, its Spanish and Catalan
// translations, and a light pronunciation hint. There is no model and nothing
// member-generated here: the content is the same for everyone, so the route only
// validates the requested event and serves the static guide. Mounted at
// /api/localphrases.
import express from 'express';
import mongoose from 'mongoose';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The curated guide. Each group has a stable key, a display title, an SF-symbol
// hint for the section, and a list of phrases shaped { en, es, ca, pronunciation }.
const LOCAL_PHRASE_GROUPS = [
  {
    key: 'greetings',
    title: 'Greetings',
    symbol: 'hand.wave.fill',
    phrases: [
      { en: 'Hello',            es: 'Hola',                 ca: 'Hola',                  pronunciation: 'OH-lah' },
      { en: 'Good morning',     es: 'Buenos días',          ca: 'Bon dia',               pronunciation: 'BWEH-nos DEE-as / bon DEE-ah' },
      { en: 'Good evening',     es: 'Buenas tardes',        ca: 'Bona tarda',            pronunciation: 'BWEH-nas TAR-des / BO-na TAR-da' },
      { en: 'Goodbye',          es: 'Adiós',                ca: 'Adéu',                  pronunciation: 'ah-DYOS / ah-DEW' },
      { en: 'Please',           es: 'Por favor',            ca: 'Si us plau',            pronunciation: 'por fah-VOR / see oos PLOW' },
      { en: 'Thank you',        es: 'Gracias',              ca: 'Gràcies',               pronunciation: 'GRAH-thyas / GRAH-syas' },
      { en: 'You’re welcome', es: 'De nada',           ca: 'De res',                pronunciation: 'deh NAH-dah / deh REHS' },
      { en: 'Nice to meet you', es: 'Encantado',            ca: 'Molt de gust',          pronunciation: 'en-kan-TAH-do / mol deh GOOST' }
    ]
  },
  {
    key: 'food',
    title: 'Food & Drink',
    symbol: 'fork.knife',
    phrases: [
      { en: 'A table for two, please', es: 'Una mesa para dos, por favor', ca: 'Una taula per a dos, si us plau', pronunciation: 'OO-na MEH-sa PA-ra dos' },
      { en: 'The menu, please',  es: 'La carta, por favor',  ca: 'La carta, si us plau',  pronunciation: 'la KAR-ta por fah-VOR' },
      { en: 'A coffee, please',  es: 'Un café, por favor',   ca: 'Un cafè, si us plau',   pronunciation: 'oon kah-FEH / oon kah-FEH' },
      { en: 'A glass of water',  es: 'Un vaso de agua',      ca: 'Un got d’aigua',   pronunciation: 'oon BAH-so deh AH-gwa / oon got DY-gwa' },
      { en: 'I’m vegetarian', es: 'Soy vegetariano',    ca: 'Sóc vegetarià',         pronunciation: 'soy beh-heh-ta-RYA-no / sok beh-zhe-ta-RYA' },
      { en: 'The bill, please',  es: 'La cuenta, por favor', ca: 'El compte, si us plau', pronunciation: 'la KWEN-ta / el KOMP-te' },
      { en: 'Cheers!',           es: '¡Salud!',         ca: 'Salut!',                pronunciation: 'sah-LOOD / sah-LOOT' }
    ]
  },
  {
    key: 'directions',
    title: 'Directions',
    symbol: 'map.fill',
    phrases: [
      { en: 'Where is...?',         es: '¿Dónde está...?', ca: 'On és...?',            pronunciation: 'DON-deh es-TAH / on EHS' },
      { en: 'How do I get to the venue?', es: '¿Cómo llego al recinto?', ca: 'Com arribo al recinte?', pronunciation: 'KO-mo YEH-go / kom ah-REE-bo' },
      { en: 'Is it far?',           es: '¿Está lejos?',         ca: 'És lluny?',            pronunciation: 'es-TAH LEH-hos / es LYOON' },
      { en: 'To the left',          es: 'A la izquierda',                 ca: 'A l’esquerra',         pronunciation: 'a la eeth-KYER-da / a les-KEH-ra' },
      { en: 'To the right',         es: 'A la derecha',                   ca: 'A la dreta',                pronunciation: 'a la deh-REH-cha / a la DREH-ta' },
      { en: 'Straight ahead',       es: 'Todo recto',                     ca: 'Tot recte',                pronunciation: 'TO-do REK-to / tot REK-te' },
      { en: 'The metro station',    es: 'La estación de metro',      ca: 'L’estació de metro', pronunciation: 'la es-ta-THYON / les-ta-SYO' }
    ]
  },
  {
    key: 'emergencies',
    title: 'Emergencies',
    symbol: 'cross.case.fill',
    phrases: [
      { en: 'Help!',                es: '¡Ayuda!',                   ca: 'Ajuda!',                   pronunciation: 'ah-YOO-da / ah-ZHOO-da' },
      { en: 'Call the police',      es: 'Llame a la policía',        ca: 'Truqui a la policia',      pronunciation: 'YAH-meh / TROO-kee' },
      { en: 'I need a doctor',      es: 'Necesito un médico',        ca: 'Necessito un metge',       pronunciation: 'neh-seh-SEE-to / neh-se-SEE-to' },
      { en: 'I’m lost',        es: 'Estoy perdido',                  ca: 'Estic perdut',             pronunciation: 'es-TOY per-DEE-do / es-TEEK per-DOOT' },
      { en: 'Where is the pharmacy?', es: '¿Dónde está la farmacia?', ca: 'On és la farmàcia?', pronunciation: 'la far-MA-thya / la far-MA-sya' },
      { en: 'It’s an emergency', es: 'Es una emergencia',            ca: 'És una emergència', pronunciation: 'es OO-na eh-mer-HEN-thya / eh-mer-ZHEN-sya' }
    ]
  }
];

// GET /api/localphrases?event=<id>
// Returns the static phrase guide for the venue city. The event is validated so
// the surface is consistent with the rest of the app (and so a future per-city
// guide can key off it), but the content is identical for everyone.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  res.json({
    city: 'Barcelona',
    languages: [
      { code: 'es', label: 'Spanish' },
      { code: 'ca', label: 'Catalan' }
    ],
    groups: LOCAL_PHRASE_GROUPS
  });
});

export default router;
