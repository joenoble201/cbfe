import { useState, useRef, useEffect, useCallback } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

const CHATBOT_TOKEN = import.meta.env.VITE_CHATBOT_TOKEN as string
const AUTH_HEADERS = { 'Authorization': `Bearer ${CHATBOT_TOKEN}`, 'Content-Type': 'application/json' }

// ─── Types ───────────────────────────────────────────────────────────────────
type Lang = 'en' | 'fr' | 'pl'
type View = 'chat' | 'kb' | 'catalog' | 'mytickets'

interface KBEntry {
  id: string
  category: string
  keywords: string[]
  title: Record<Lang, string>
  body: Record<Lang, string>
}

interface ChatMessage {
  role: 'user' | 'bot'
  content: string
  isQuickReply?: boolean
  ticketId?: number
}

interface ServiceCategory {
  id: number
  name: string
  description: string | null
}

interface ServiceItem {
  id: number
  display_id: number
  name: string
  short_description: string
  description: string
  category_id: number
  workspace_id: number
}

interface TrackedTicket {
  id: number
  subject: string
  status: number
  lastChecked: string
}

type FlowStep = {
  message: Record<Lang, string>
  options?: { label: Record<Lang, string>; next?: string; resolve?: boolean; escalate?: boolean }[]
}

// ─── Translations ────────────────────────────────────────────────────────────
const T = {
  headerTitle: { en: 'Dobby IT Support', fr: 'Dobby Support IT', pl: 'Dobby Wsparcie IT' },
  treats: { en: 'Treats', fr: 'Friandises', pl: 'Smaczki' },
  feed: { en: 'Feed Dobby', fr: 'Nourrir Dobby', pl: 'Nakarm Dobby\'ego' },
  soundOn: { en: 'Sound', fr: 'Son', pl: 'Dźwięk' },
  kb: { en: 'Knowledge Base', fr: 'Base de connaissances', pl: 'Baza wiedzy' },
  kbBack: { en: 'Back to chat', fr: 'Retour au chat', pl: 'Powrót do czatu' },
  catalog: { en: 'Services', fr: 'Services', pl: 'Usługi' },
  catalogTitle: { en: 'Service Catalog', fr: 'Catalogue de services', pl: 'Katalog usług' },
  requestThis: { en: 'Request this', fr: 'Demander', pl: 'Zamów' },
  myTickets: { en: 'My Tickets', fr: 'Mes Tickets', pl: 'Moje Zgłoszenia' },
  placeholder: { en: 'Ask Dobby anything...', fr: 'Demandez à Dobby...', pl: 'Zapytaj Dobby\'ego...' },
  send: { en: 'Send', fr: 'Envoyer', pl: 'Wyślij' },
  greeting: {
    en: "Woof! 🐾 I'm Dobby, your IT support buddy at Inspired Pet Nutrition! How can I help you today?",
    fr: "Ouaf ! 🐾 Je suis Dobby, votre assistant IT chez Inspired Pet Nutrition ! Comment puis-je vous aider ?",
    pl: "Hau! 🐾 Jestem Dobby, Twój pomocnik IT w Inspired Pet Nutrition! Jak mogę Ci pomóc?"
  },
  quickPassword: { en: '🔑 Password Reset', fr: '🔑 Mot de passe', pl: '🔑 Reset hasła' },
  quickSoftware: { en: '💿 Software / Access', fr: '💿 Logiciel / Accès', pl: '💿 Oprogramowanie' },
  quickHardware: { en: '🖥️ Hardware Issue', fr: '🖥️ Matériel', pl: '🖥️ Sprzęt' },
  quickHuman: { en: '👤 Talk to a Human', fr: '👤 Parler à un humain', pl: '👤 Człowiek' },
  quickCatalog: { en: '📋 Browse Services', fr: '📋 Voir les services', pl: '📋 Przeglądaj usługi' },
  quickReport: { en: '🚨 Report an Issue', fr: '🚨 Signaler un problème', pl: '🚨 Zgłoś problem' },
  resolved: {
    en: "Glad I could help! 🐾 You earned a treat! Woof!",
    fr: "Content d'avoir pu aider ! 🐾 Vous avez gagné une friandise ! Ouaf !",
    pl: "Cieszę się, że mogłem pomóc! 🐾 Zdobywasz smaczek! Hau!"
  },
  escalated: {
    en: "No worries! I'll create a ticket for you. A human from the IT team will be in touch soon. 🐾",
    fr: "Pas de souci ! Je vais créer un ticket. Un humain de l'équipe IT vous contactera bientôt. 🐾",
    pl: "Nie ma problemu! Utworzę zgłoszenie. Ktoś z zespołu IT wkrótce się odezwie. 🐾"
  },
  milestone5: {
    en: "🎉🐾 WOW! 5 treats! You're now a **Good Boy Supporter**! Dobby is SO happy!",
    fr: "🎉🐾 OUAH ! 5 friandises ! Vous êtes maintenant un **Super Supporteur** !",
    pl: "🎉🐾 WOW! 5 smaczków! Masz teraz rangę **Dobry Wspieracz**!"
  },
  milestone10: {
    en: "🏆🐾 INCREDIBLE! 10 treats! You're a **Legendary Treat Master**! Dobby will remember this forever!",
    fr: "🏆🐾 INCROYABLE ! 10 friandises ! Vous êtes un **Maître Légendaire** !",
    pl: "🏆🐾 NIESAMOWITE! 10 smaczków! Jesteś **Legendarnym Mistrzem Smaczków**!"
  },
  feedResponses: {
    en: [
      "Woof! Thanks for the kibble! 🦴 Now, back to fixing your IT problems!",
      "Mmm, delicious! 🐾 Dobby is fuelled up and ready to troubleshoot!",
      "*happy munching noises* 🦴 You're the best! What can I help with?",
      "BORK! That was the good stuff! Premium kibble energy activated! ⚡🐾"
    ],
    fr: [
      "Ouaf ! Merci pour les croquettes ! 🦴 Retour aux problèmes IT !",
      "Mmm, délicieux ! 🐾 Dobby est rechargé et prêt !",
      "*bruits de mastication joyeux* 🦴 Vous êtes le meilleur !",
      "OUAF ! C'était du premium ! Énergie activée ! ⚡🐾"
    ],
    pl: [
      "Hau! Dzięki za karmę! 🦴 Wracam do naprawiania IT!",
      "Mniam, pyszne! 🐾 Dobby naładowany i gotowy!",
      "*radosne chrupanie* 🦴 Jesteś najlepszy!",
      "HAU! To było premium! Energia aktywowana! ⚡🐾"
    ]
  },
  errorMsg: {
    en: "Woof... something went wrong. 🐾 Try again, or ask to talk to a human!",
    fr: "Ouaf... quelque chose a mal tourné. 🐾 Réessayez ou demandez un humain !",
    pl: "Hau... coś poszło nie tak. 🐾 Spróbuj ponownie lub poproś o człowieka!"
  },
  humanFlow: {
    en: "I'm connecting you with a human. A ticket has been created and someone from IT will reach out shortly. 🐾",
    fr: "Je vous mets en contact avec un humain. Un ticket a été créé. 🐾",
    pl: "Łączę Cię z człowiekiem. Zgłoszenie zostało utworzone. 🐾"
  },
  ticketUpdate: {
    en: "📬 Update on ticket #{{id}}: Status changed to **{{status}}**",
    fr: "📬 Mise à jour du ticket #{{id}} : Statut changé en **{{status}}**",
    pl: "📬 Aktualizacja zgłoszenia #{{id}}: Status zmieniony na **{{status}}**"
  },
  ticketReply: {
    en: "💬 New reply on ticket #{{id}}: {{preview}}",
    fr: "💬 Nouvelle réponse sur le ticket #{{id}} : {{preview}}",
    pl: "💬 Nowa odpowiedź na zgłoszenie #{{id}}: {{preview}}"
  },
  noTickets: {
    en: "No tracked tickets yet. When Dobby creates a ticket for you, it'll appear here!",
    fr: "Pas encore de tickets suivis. Quand Dobby créera un ticket, il apparaîtra ici !",
    pl: "Brak śledzonych zgłoszeń. Gdy Dobby utworzy zgłoszenie, pojawi się tutaj!"
  }
}

const STATUS_LABELS: Record<number, Record<Lang, string>> = {
  2: { en: 'Open', fr: 'Ouvert', pl: 'Otwarty' },
  3: { en: 'Pending', fr: 'En attente', pl: 'Oczekujący' },
  4: { en: 'Resolved', fr: 'Résolu', pl: 'Rozwiązany' },
  5: { en: 'Closed', fr: 'Fermé', pl: 'Zamknięty' },
  6: { en: 'Work In Progress', fr: 'En cours', pl: 'W trakcie' },
  7: { en: 'Assigned to Vendor', fr: 'Assigné au fournisseur', pl: 'Przypisany do dostawcy' },
  8: { en: 'On Hold', fr: 'En pause', pl: 'Wstrzymany' },
}

// ─── Knowledge Base ──────────────────────────────────────────────────────────
const KB: KBEntry[] = [
  {
    id: 'password-reset', category: 'account',
    keywords: ['password', 'reset', 'forgot', 'locked', 'login', 'mot de passe', 'hasło', 'zalogować', 'connexion'],
    title: { en: 'How to Reset Your Password', fr: 'Comment réinitialiser votre mot de passe', pl: 'Jak zresetować hasło' },
    body: {
      en: '**Self-service password reset:**\n1. Go to [aka.ms/sspr](https://aka.ms/sspr)\n2. Enter your company email\n3. Complete MFA verification\n4. Choose a new password (min 12 chars)\n5. Click Submit\n\n**Locked out of MFA too?** Contact IT Support directly.',
      fr: '**Réinitialisation en libre-service :**\n1. Allez sur [aka.ms/sspr](https://aka.ms/sspr)\n2. Entrez votre email pro\n3. Complétez la vérification MFA\n4. Choisissez un nouveau mot de passe (min 12 caractères)\n5. Soumettez\n\n**MFA aussi bloqué ?** Contactez IT.',
      pl: '**Samodzielny reset hasła:**\n1. Przejdź do [aka.ms/sspr](https://aka.ms/sspr)\n2. Wpisz firmowy email\n3. Potwierdź MFA\n4. Wybierz nowe hasło (min 12 znaków)\n5. Zatwierdź\n\n**MFA też nie działa?** Skontaktuj się z IT.'
    }
  },
  {
    id: 'software-request', category: 'software',
    keywords: ['software', 'install', 'access', 'application', 'app', 'logiciel', 'accès', 'oprogramowanie', 'dostęp', 'program'],
    title: { en: 'How to Request Software or Access', fr: 'Comment demander un logiciel ou un accès', pl: 'Jak zamówić oprogramowanie lub dostęp' },
    body: {
      en: '**To request software or access:**\n1. Use the **Service Catalog** in this chatbot (click 📋)\n2. Find the software/access you need\n3. Click "Request this" to start\n4. Dobby will help you fill in the details\n5. Your manager will approve, then IT provisions it',
      fr: '**Pour demander un logiciel ou un accès :**\n1. Utilisez le **Catalogue** dans ce chatbot (cliquez 📋)\n2. Trouvez le logiciel/accès\n3. Cliquez "Demander"\n4. Dobby vous aidera\n5. Votre responsable approuvera',
      pl: '**Aby zamówić oprogramowanie lub dostęp:**\n1. Użyj **Katalogu usług** w tym chatbocie (kliknij 📋)\n2. Znajdź oprogramowanie/dostęp\n3. Kliknij "Zamów"\n4. Dobby pomoże Ci uzupełnić dane\n5. Przełożony zatwierdzi'
    }
  },
  {
    id: 'hardware-common', category: 'hardware',
    keywords: ['laptop', 'computer', 'screen', 'monitor', 'keyboard', 'mouse', 'slow', 'broken', 'ordinateur', 'écran', 'komputer', 'ekran', 'wolny'],
    title: { en: 'Common Hardware Issues', fr: 'Problèmes matériels courants', pl: 'Częste problemy sprzętowe' },
    body: {
      en: '**Laptop slow?** Restart → close unused tabs → check Windows updates\n**Monitor not displaying?** Check cables → Win+P → try different port\n**Keyboard/mouse not working?** Replace batteries / try different USB port → restart\n**Need new hardware?** Use the Service Catalog in this chatbot!',
      fr: '**Ordinateur lent ?** Redémarrez → fermez les onglets → mises à jour Windows\n**Écran ?** Vérifiez câbles → Win+P → autre port\n**Clavier/souris ?** Piles / autre port USB → redémarrez\n**Nouveau matériel ?** Utilisez le Catalogue de services !',
      pl: '**Wolny laptop?** Restart → zamknij karty → aktualizacje Windows\n**Monitor?** Sprawdź kable → Win+P → inny port\n**Klawiatura/mysz?** Baterie / inny port USB → restart\n**Nowy sprzęt?** Użyj Katalogu usług!'
    }
  },
  {
    id: 'vpn-setup', category: 'network',
    keywords: ['vpn', 'remote', 'connect', 'connection', 'work from home', 'connexion', 'distance', 'zdalny', 'połączenie'],
    title: { en: 'VPN Setup & Troubleshooting', fr: 'VPN - Configuration et dépannage', pl: 'VPN - Konfiguracja i problemy' },
    body: {
      en: '**VPN not connecting?**\n1. Check internet first\n2. Restart VPN app\n3. Disconnect/reconnect Wi-Fi\n4. Restart laptop\n5. Try mobile hotspot if on public Wi-Fi\n\n**Need VPN access?** Request it via Service Catalog → VPN Access',
      fr: '**VPN ne connecte pas ?**\n1. Vérifiez internet\n2. Redémarrez l\'app VPN\n3. Reconnectez Wi-Fi\n4. Redémarrez\n5. Essayez hotspot mobile\n\n**Besoin d\'accès VPN ?** Catalogue → Accès VPN',
      pl: '**VPN nie łączy?**\n1. Sprawdź internet\n2. Restart aplikacji VPN\n3. Rozłącz/połącz Wi-Fi\n4. Restart laptopa\n5. Spróbuj hotspot z telefonu\n\n**Potrzebujesz VPN?** Katalog → Dostęp VPN'
    }
  },
  {
    id: 'email-issues', category: 'email',
    keywords: ['email', 'outlook', 'mail', 'send', 'receive', 'calendar', 'teams', 'poczta', 'wysłać'],
    title: { en: 'Email & Outlook Troubleshooting', fr: 'Dépannage Email/Outlook', pl: 'Problemy z pocztą/Outlookiem' },
    body: {
      en: '**Outlook not syncing?** Try outlook.office.com → if web works, restart Outlook desktop\n**Can\'t send/receive?** Check internet → check Outbox → try Outlook web\n**Teams not working?** Clear cache → restart → try teams.microsoft.com',
      fr: '**Outlook ne sync pas ?** Essayez outlook.office.com → si web OK, redémarrez Outlook\n**Envoi/réception ?** Internet → Boîte d\'envoi → Outlook web\n**Teams ?** Cache → redémarrez → teams.microsoft.com',
      pl: '**Outlook nie sync?** Spróbuj outlook.office.com → jeśli web OK, restart Outlooka\n**Nie wysyła/odbiera?** Internet → Skrzynka nadawcza → Outlook web\n**Teams?** Cache → restart → teams.microsoft.com'
    }
  },
  {
    id: 'onboarding', category: 'onboarding',
    keywords: ['new', 'starter', 'onboarding', 'first day', 'nouveau', 'premier jour', 'nowy', 'pierwszy dzień'],
    title: { en: 'New Colleague IT Onboarding', fr: 'Intégration IT nouveau collaborateur', pl: 'Onboarding IT nowego pracownika' },
    body: {
      en: '**Welcome!** 🐾 IT sets up: laptop, email/M365, VPN, Freshservice portal, business apps.\n\n**First day:** Sign in → set up MFA (Authenticator) → change password → open Teams → bookmark IT portal',
      fr: '**Bienvenue !** 🐾 IT prépare : laptop, email/M365, VPN, portail Freshservice, apps métier.\n\n**Premier jour :** Connectez-vous → MFA → changez mot de passe → Teams → favoris portail IT',
      pl: '**Witamy!** 🐾 IT przygotowuje: laptop, email/M365, VPN, portal Freshservice, aplikacje.\n\n**Pierwszy dzień:** Zaloguj się → MFA → zmień hasło → Teams → zakładki portal IT'
    }
  },
]

// ─── Support Flows ───────────────────────────────────────────────────────────
const FLOWS: Record<string, Record<string, FlowStep>> = {
  password: {
    start: {
      message: {
        en: "Let's get your password sorted! 🔑 Can you still sign in?",
        fr: "Réglons ce mot de passe ! 🔑 Pouvez-vous encore vous connecter ?",
        pl: "Zajmijmy się hasłem! 🔑 Możesz się jeszcze zalogować?"
      },
      options: [
        { label: { en: 'I can still sign in', fr: 'Je peux me connecter', pl: 'Mogę się zalogować' }, next: 'canSignIn' },
        { label: { en: 'Completely locked out', fr: 'Complètement bloqué', pl: 'Całkowicie zablokowany' }, next: 'lockedOut' },
      ]
    },
    canSignIn: {
      message: {
        en: "Great! Go to **aka.ms/sspr** → enter your email → complete MFA → set new password.\n\nDid that work?",
        fr: "Super ! Allez sur **aka.ms/sspr** → email → MFA → nouveau mot de passe.\n\nÇa a marché ?",
        pl: "Świetnie! Przejdź do **aka.ms/sspr** → email → MFA → nowe hasło.\n\nUdało się?"
      },
      options: [
        { label: { en: 'Yes, it worked!', fr: 'Oui !', pl: 'Tak!' }, resolve: true },
        { label: { en: 'No, still stuck', fr: 'Non, toujours bloqué', pl: 'Nie, nadal problem' }, next: 'lockedOut' },
      ]
    },
    lockedOut: {
      message: {
        en: "I'll escalate to IT — they'll verify your identity and reset your password + MFA.",
        fr: "Je transfère à IT — ils vérifieront votre identité et réinitialiseront tout.",
        pl: "Przekazuję do IT — zweryfikują Twoją tożsamość i zresetują hasło + MFA."
      },
      options: [
        { label: { en: 'Create a ticket', fr: 'Créer un ticket', pl: 'Utwórz zgłoszenie' }, escalate: true },
      ]
    }
  },
  hardware: {
    start: {
      message: {
        en: "Hardware trouble? 🖥️ What's going on?",
        fr: "Problème matériel ? 🖥️ Que se passe-t-il ?",
        pl: "Problem ze sprzętem? 🖥️ Co się dzieje?"
      },
      options: [
        { label: { en: 'Laptop is slow', fr: 'Ordinateur lent', pl: 'Wolny laptop' }, next: 'slow' },
        { label: { en: 'Something is broken', fr: 'Quelque chose est cassé', pl: 'Coś zepsute' }, escalate: true },
        { label: { en: 'Need new hardware', fr: 'Nouveau matériel', pl: 'Nowy sprzęt' }, next: 'needNew' },
      ]
    },
    slow: {
      message: {
        en: "Try: **Restart** (full shutdown → 30s → on) → **close unused tabs** → **check Windows updates**.\n\nDid that help?",
        fr: "Essayez : **Redémarrez** → **fermez les onglets** → **mises à jour Windows**.\n\nMieux ?",
        pl: "Spróbuj: **Restart** → **zamknij karty** → **aktualizacje Windows**.\n\nPomogło?"
      },
      options: [
        { label: { en: 'Yes, much better!', fr: 'Oui, mieux !', pl: 'Tak, lepiej!' }, resolve: true },
        { label: { en: 'Still slow', fr: 'Toujours lent', pl: 'Nadal wolny' }, escalate: true },
      ]
    },
    needNew: {
      message: {
        en: "Check the **Service Catalog** — I have laptops, monitors, keyboards, headsets and more! Click 📋 Services to browse.",
        fr: "Consultez le **Catalogue** — laptops, écrans, claviers, casques et plus ! Cliquez 📋.",
        pl: "Sprawdź **Katalog usług** — laptopy, monitory, klawiatury, słuchawki i więcej! Kliknij 📋."
      },
      options: [
        { label: { en: 'Got it, thanks!', fr: 'Compris, merci !', pl: 'Rozumiem, dzięki!' }, resolve: true },
      ]
    }
  },
}

// ─── KB Search ───────────────────────────────────────────────────────────────
function searchKB(query: string, lang: Lang): KBEntry[] {
  const q = query.toLowerCase()
  const words = q.split(/\s+/).filter(w => w.length > 2)
  const scored = KB.map(entry => {
    let score = 0
    for (const kw of entry.keywords) {
      if (q.includes(kw)) score += 3
      for (const w of words) {
        if (kw.includes(w) || w.includes(kw)) score += 1
      }
    }
    const title = entry.title[lang].toLowerCase()
    for (const w of words) { if (title.includes(w)) score += 2 }
    return { entry, score }
  }).filter(s => s.score > 0)
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, 3).map(s => s.entry)
}

// ─── Dobby SVG Avatar ────────────────────────────────────────────────────────
function DobbyAvatar({ animate, className = '' }: { animate?: 'idle' | 'wag' | 'happy' | 'eat'; className?: string }) {
  const happyClass = animate === 'happy' || animate === 'eat' ? 'animate-bounce-gentle' : ''
  const breatheClass = animate === 'idle' ? 'animate-breathe' : ''
  return (
    <div className={`relative ${className} ${happyClass}`}>
      <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" className={`w-full h-full ${breatheClass}`}>
        <ellipse cx="60" cy="85" rx="28" ry="22" fill="#8B6D5C" />
        <ellipse cx="60" cy="85" rx="20" ry="15" fill="#A0896F" />
        <ellipse cx="60" cy="78" rx="12" ry="8" fill="#C4A882" />
        <circle cx="60" cy="48" r="26" fill="#5C4A3A" />
        <ellipse cx="60" cy="56" rx="16" ry="12" fill="#8B7355" />
        <path d="M 52 32 Q 60 28 68 32 Q 65 38 60 40 Q 55 38 52 32" fill="#3D2E22" opacity="0.4" />
        <circle cx="50" cy="44" r="5" fill="#1a1a1a" />
        <circle cx="70" cy="44" r="5" fill="#1a1a1a" />
        <circle cx="51.5" cy="42.5" r="1.8" fill="white" opacity="0.8" />
        <circle cx="71.5" cy="42.5" r="1.8" fill="white" opacity="0.8" />
        <path d="M 44 38 Q 48 36 54 38" stroke="#C4A882" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M 66 38 Q 72 36 76 38" stroke="#C4A882" strokeWidth="2" fill="none" strokeLinecap="round" />
        <ellipse cx="60" cy="54" rx="5" ry="3.5" fill="#1a1a1a" />
        <path d="M 55 58 Q 60 62 65 58" stroke="#3D2E22" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        <line x1="60" y1="57" x2="60" y2="60" stroke="#3D2E22" strokeWidth="1.2" />
        <path d="M 36 38 Q 30 15 42 30 Q 44 35 40 40" fill="#5C4A3A" />
        <path d="M 38 36 Q 33 20 43 31" fill="#8B6D5C" opacity="0.5" />
        <path d="M 84 38 Q 90 15 78 30 Q 76 35 80 40" fill="#5C4A3A" />
        <path d="M 82 36 Q 87 20 77 31" fill="#8B6D5C" opacity="0.5" />
        <ellipse cx="45" cy="102" rx="8" ry="5" fill="#5C4A3A" />
        <ellipse cx="75" cy="102" rx="8" ry="5" fill="#5C4A3A" />
        <ellipse cx="45" cy="103" rx="5" ry="3" fill="#C4A882" />
        <ellipse cx="75" cy="103" rx="5" ry="3" fill="#C4A882" />
        <g className={animate === 'wag' ? 'animate-wag' : ''} style={{ transformOrigin: '88px 80px' }}>
          <path d="M 88 80 Q 100 72 96 65" stroke="#5C4A3A" strokeWidth="5" fill="none" strokeLinecap="round" />
        </g>
        <path d="M 40 68 Q 60 74 80 68" stroke="#1a4d3c" strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="60" cy="72" r="3" fill="#FFD700" />
        <g className="animate-blink">
          <rect x="44" y="40" width="13" height="9" fill="#5C4A3A" rx="2" opacity="0" />
          <rect x="64" y="40" width="13" height="9" fill="#5C4A3A" rx="2" opacity="0" />
        </g>
      </svg>
      {animate === 'eat' && <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 text-lg animate-bounce">🦴</div>}
    </div>
  )
}

function ThinkingIndicator({ progressText }: { progressText?: string }) {
  return (
    <div className="flex items-start gap-2 msg-bubble">
      <DobbyAvatar animate="wag" className="w-7 h-7 mt-1 shrink-0" />
      <div className="max-w-[80%] px-3 py-2 rounded-2xl rounded-bl-sm bg-white text-gray-800 shadow-sm border border-gray-100">
        <div className="flex items-center gap-1.5">
          <span className="text-base animate-paw-1">🐾</span>
          <span className="text-base animate-paw-2">🐾</span>
          <span className="text-base animate-paw-3">🐾</span>
        </div>
        {progressText && (
          <div key={progressText} className="text-[11px] text-[#1a4d3c]/70 mt-1.5 animate-slide-up font-medium animate-progress-pulse">
            {progressText}
          </div>
        )}
      </div>
    </div>
  )
}

function Celebration({ type }: { type: 'confetti' | 'paws' }) {
  const items = Array.from({ length: type === 'confetti' ? 30 : 15 })
  return (
    <div className="fixed inset-0 pointer-events-none z-[9999]">
      {items.map((_, i) => (
        <div key={i} className="absolute text-2xl animate-confetti-fall"
          style={{ left: `${Math.random() * 100}%`, animationDelay: `${Math.random()}s`, top: '-30px' }}>
          {type === 'paws' ? '🐾' : ['🎉', '🦴', '🐾', '⭐', '🎊'][i % 5]}
        </div>
      ))}
    </div>
  )
}

function PawSendAnimation({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <div className="fixed bottom-24 right-8 pointer-events-none z-50">
      {[0, 1, 2].map(i => (
        <div key={i} className="absolute text-xl opacity-0 animate-paw-send" style={{ animationDelay: `${i * 0.15}s` }}>🐾</div>
      ))}
    </div>
  )
}

// ─── KB Browser View ─────────────────────────────────────────────────────────
function KBView({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const categories = [...new Set(KB.map(e => e.category))]
  const catLabels: Record<string, Record<Lang, string>> = {
    account: { en: 'Account & Security', fr: 'Compte & Sécurité', pl: 'Konto i bezpieczeństwo' },
    software: { en: 'Software & Access', fr: 'Logiciels & Accès', pl: 'Oprogramowanie i dostęp' },
    hardware: { en: 'Hardware', fr: 'Matériel', pl: 'Sprzęt' },
    network: { en: 'Network', fr: 'Réseau', pl: 'Sieć' },
    email: { en: 'Email', fr: 'Email', pl: 'Poczta' },
    onboarding: { en: 'Getting Started', fr: 'Démarrage', pl: 'Start' },
  }
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between p-3 border-b border-[#1a4d3c]/20">
        <h2 className="text-sm font-bold text-[#1a4d3c]">📚 {T.kb[lang]}</h2>
        <button onClick={onClose} className="text-xs text-[#1a4d3c] hover:underline cursor-pointer">← {T.kbBack[lang]}</button>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {categories.map(cat => (
          <div key={cat}>
            <h3 className="text-xs font-bold text-[#1a4d3c]/70 uppercase tracking-wider mb-1">{catLabels[cat]?.[lang] ?? cat}</h3>
            <div className="space-y-1">
              {KB.filter(e => e.category === cat).map(entry => (
                <div key={entry.id} className="border border-[#1a4d3c]/10 rounded-lg overflow-hidden">
                  <button onClick={() => setExpandedId(expandedId === entry.id ? null : entry.id)}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-[#1a4d3c] hover:bg-[#1a4d3c]/5 transition-colors flex items-center justify-between cursor-pointer">
                    <span>{entry.title[lang]}</span>
                    <span className={`text-[10px] transition-transform ${expandedId === entry.id ? 'rotate-90' : ''}`}>▶</span>
                  </button>
                  {expandedId === entry.id && (
                    <div className="px-3 pb-2 text-xs text-gray-700 border-t border-[#1a4d3c]/5 pt-2 prose-chat">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{entry.body[lang]}</ReactMarkdown>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── Service Catalog View ────────────────────────────────────────────────────
function CatalogView({ lang, onClose, onRequest }: { lang: Lang; onClose: () => void; onRequest: (item: ServiceItem) => void }) {
  const [items, setItems] = useState<ServiceItem[]>([])
  const [categories, setCategories] = useState<ServiceCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [expandedCat, setExpandedCat] = useState<number | null>(null)
  const [search, setSearch] = useState('')

  useEffect(() => {
    fetch('/api/service-catalog', { headers: AUTH_HEADERS })
      .then(r => r.json())
      .then(data => {
        setItems(data.items ?? [])
        setCategories(data.categories ?? [])
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  const searchLower = search.toLowerCase()
  const filteredItems = search
    ? items.filter(i => i.name.toLowerCase().includes(searchLower) || (i.short_description ?? '').toLowerCase().includes(searchLower))
    : items

  const catMap = new Map(categories.map(c => [c.id, c]))
  const grouped = new Map<number, ServiceItem[]>()
  for (const item of filteredItems) {
    const list = grouped.get(item.category_id) ?? []
    list.push(item)
    grouped.set(item.category_id, list)
  }

  const requestLabel = T.requestThis[lang]

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-[#1a4d3c]/20">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-bold text-[#1a4d3c]">📋 {T.catalogTitle[lang]}</h2>
          <button onClick={onClose} className="text-xs text-[#1a4d3c] hover:underline cursor-pointer">← {T.kbBack[lang]}</button>
        </div>
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={lang === 'fr' ? 'Rechercher...' : lang === 'pl' ? 'Szukaj...' : 'Search services...'}
          className="w-full text-xs px-3 py-1.5 rounded-full bg-gray-50 border border-gray-200 outline-none focus:border-[#1a4d3c]/40"
        />
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {loading ? (
          <div className="flex items-center justify-center py-8 text-gray-400 text-sm">Loading services...</div>
        ) : (
          [...grouped.entries()].map(([catId, catItems]) => {
            const cat = catMap.get(catId)
            const isExpanded = expandedCat === catId || !!search
            return (
              <div key={catId} className="border border-[#1a4d3c]/10 rounded-lg overflow-hidden">
                <button
                  onClick={() => setExpandedCat(isExpanded && !search ? null : catId)}
                  className="w-full text-left px-3 py-2 text-xs font-bold text-[#1a4d3c] hover:bg-[#1a4d3c]/5 flex items-center justify-between cursor-pointer"
                >
                  <span>{cat?.name ?? 'Other'} <span className="font-normal text-[#1a4d3c]/50">({catItems.length})</span></span>
                  <span className={`text-[10px] transition-transform ${isExpanded ? 'rotate-90' : ''}`}>▶</span>
                </button>
                {isExpanded && (
                  <div className="border-t border-[#1a4d3c]/5">
                    {catItems.map(item => (
                      <div key={item.id} className="flex items-center justify-between px-3 py-1.5 hover:bg-[#1a4d3c]/3 border-b border-[#1a4d3c]/5 last:border-b-0">
                        <div className="flex-1 min-w-0 mr-2">
                          <div className="text-xs font-medium text-gray-800 truncate">{item.name}</div>
                          {item.short_description && (
                            <div className="text-[10px] text-gray-500 truncate">{item.short_description}</div>
                          )}
                        </div>
                        <button
                          onClick={() => onRequest(item)}
                          className="text-[10px] px-2 py-0.5 rounded-full bg-[#1a4d3c] text-white hover:bg-[#153f30] transition-colors cursor-pointer shrink-0"
                        >
                          {requestLabel}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

// ─── My Tickets View ─────────────────────────────────────────────────────────
function MyTicketsView({ lang, tickets, onClose }: { lang: Lang; tickets: TrackedTicket[]; onClose: () => void }) {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between p-3 border-b border-[#1a4d3c]/20">
        <h2 className="text-sm font-bold text-[#1a4d3c]">🎫 {T.myTickets[lang]}</h2>
        <button onClick={onClose} className="text-xs text-[#1a4d3c] hover:underline cursor-pointer">← {T.kbBack[lang]}</button>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {tickets.length === 0 ? (
          <div className="text-center py-8 text-gray-400 text-xs">{T.noTickets[lang]}</div>
        ) : (
          tickets.map(t => (
            <div key={t.id} className="border border-[#1a4d3c]/10 rounded-lg p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#1a4d3c]">#{t.id}</span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                  t.status === 2 ? 'bg-green-100 text-green-700' :
                  t.status === 3 ? 'bg-yellow-100 text-yellow-700' :
                  t.status === 4 ? 'bg-blue-100 text-blue-700' :
                  t.status === 5 ? 'bg-gray-100 text-gray-500' :
                  'bg-purple-100 text-purple-700'
                }`}>
                  {STATUS_LABELS[t.status]?.[lang] ?? `Status ${t.status}`}
                </span>
              </div>
              <div className="text-xs text-gray-700 mt-1">{t.subject}</div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

// ─── WebSocket Hook ──────────────────────────────────────────────────────────
function useWebSocket() {
  const wsRef = useRef<WebSocket | null>(null)
  const handlersRef = useRef<Map<string, (data: Record<string, unknown>) => void>>(new Map())
  const reconnectTimer = useRef<ReturnType<typeof setTimeout>>()
  const [connected, setConnected] = useState(false)

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const ws = new WebSocket(`${protocol}//${window.location.hostname}:3001/ws?token=${CHATBOT_TOKEN}`)

    ws.onopen = () => {
      setConnected(true)
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current)
    }

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data)
      const requestId = data.requestId as string | undefined
      if (requestId) {
        const handler = handlersRef.current.get(requestId)
        handler?.(data)
      }
    }

    ws.onclose = () => {
      setConnected(false)
      reconnectTimer.current = setTimeout(connect, 2000)
    }

    ws.onerror = () => {
      ws.close()
    }

    wsRef.current = ws
  }, [])

  useEffect(() => {
    connect()
    return () => {
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current)
      wsRef.current?.close()
    }
  }, [connect])

  const sendMessage = useCallback((
    message: string,
    lang: string,
    kbContext: { title: string; body: string }[],
    onEvent: (data: Record<string, unknown>) => void
  ): string => {
    const requestId = crypto.randomUUID()
    handlersRef.current.set(requestId, onEvent)

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: 'chat',
        message,
        lang,
        kbContext,
        requestId,
      }))
    }

    return requestId
  }, [])

  const removeHandler = useCallback((requestId: string) => {
    handlersRef.current.delete(requestId)
  }, [])

  return { connected, sendMessage, removeHandler }
}

// ─── Main App ────────────────────────────────────────────────────────────────
function App() {
  const [isOpen, setIsOpen] = useState(false)
  const [view, setView] = useState<View>('chat')
  const [lang, setLang] = useState<Lang>('en')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [progressText, setProgressText] = useState<string | undefined>()
  const [treats, setTreats] = useState(0)
  const [feedCount, setFeedCount] = useState(0)
  const [dobbyAnim, setDobbyAnim] = useState<'idle' | 'wag' | 'happy' | 'eat'>('idle')
  const [soundOn, setSoundOn] = useState(false)
  const [celebration, setCelebration] = useState<'confetti' | 'paws' | null>(null)
  const [showPawSend, setShowPawSend] = useState(false)
  const [activeFlow, setActiveFlow] = useState<{ flow: string; step: string } | null>(null)
  const [hasGreeted, setHasGreeted] = useState(false)
  const [trackedTickets, setTrackedTickets] = useState<TrackedTicket[]>([])
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const activeRequestRef = useRef<string | null>(null)

  const { connected, sendMessage: wsSend, removeHandler } = useWebSocket()

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading, progressText])

  useEffect(() => {
    if (isOpen && !hasGreeted) {
      setHasGreeted(true)
      setMessages([{ role: 'bot', content: T.greeting[lang] }])
      triggerWag()
    }
  }, [isOpen, hasGreeted, lang])

  // Poll tracked tickets for updates
  useEffect(() => {
    if (trackedTickets.length === 0) return
    const interval = setInterval(async () => {
      for (const ticket of trackedTickets) {
        try {
          const res = await fetch(`/api/tickets/${ticket.id}/updates?since=${ticket.lastChecked}`, { headers: AUTH_HEADERS })
          const data = await res.json()
          if (data.ticket.status !== ticket.status) {
            const statusLabel = STATUS_LABELS[data.ticket.status]?.[lang] ?? `Status ${data.ticket.status}`
            const msg = T.ticketUpdate[lang].replace('{{id}}', String(ticket.id)).replace('{{status}}', statusLabel)
            addBotMessage(msg)
            setTrackedTickets(prev => prev.map(t =>
              t.id === ticket.id ? { ...t, status: data.ticket.status, lastChecked: new Date().toISOString() } : t
            ))
          }
          if (data.newConversations?.length > 0) {
            for (const convo of data.newConversations) {
              const preview = (convo.body_text ?? '').slice(0, 80) + '...'
              const msg = T.ticketReply[lang].replace('{{id}}', String(ticket.id)).replace('{{preview}}', preview)
              addBotMessage(msg)
            }
            setTrackedTickets(prev => prev.map(t =>
              t.id === ticket.id ? { ...t, lastChecked: new Date().toISOString() } : t
            ))
          }
        } catch { /* ignore polling errors */ }
      }
    }, 30000)
    return () => clearInterval(interval)
  }, [trackedTickets, lang])

  const triggerWag = useCallback(() => {
    setDobbyAnim('wag')
    setTimeout(() => setDobbyAnim('idle'), 1500)
  }, [])

  const triggerHappy = useCallback(() => {
    setDobbyAnim('happy')
    setTimeout(() => setDobbyAnim('idle'), 2000)
  }, [])

  const playBork = useCallback(() => {
    if (!soundOn) return
    const ctx = new AudioContext()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.frequency.setValueAtTime(350, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(200, ctx.currentTime + 0.15)
    gain.gain.setValueAtTime(0.3, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2)
    osc.start(ctx.currentTime)
    osc.stop(ctx.currentTime + 0.2)
  }, [soundOn])

  const addBotMessage = useCallback((content: string, ticketId?: number) => {
    setMessages(prev => [...prev, { role: 'bot', content, ticketId }])
    triggerWag()
  }, [triggerWag])

  const trackTicket = useCallback((id: number, subject?: string) => {
    setTrackedTickets(prev => {
      if (prev.find(t => t.id === id)) return prev
      return [...prev, { id, subject: subject ?? `Ticket #${id}`, status: 2, lastChecked: new Date().toISOString() }]
    })
  }, [])

  const awardTreat = useCallback(() => {
    setTreats(prev => {
      const next = prev + 1
      if (next === 5) {
        setCelebration('paws')
        setTimeout(() => setCelebration(null), 3000)
        setTimeout(() => addBotMessage(T.milestone5[lang]), 500)
      } else if (next === 10) {
        setCelebration('confetti')
        setTimeout(() => setCelebration(null), 3000)
        setTimeout(() => addBotMessage(T.milestone10[lang]), 500)
      }
      return next
    })
    triggerHappy()
  }, [lang, addBotMessage, triggerHappy])

  const handleFlowOption = useCallback((option: { resolve?: boolean; escalate?: boolean; next?: string; label: Record<Lang, string> }, flowKey: string) => {
    setMessages(prev => [...prev, { role: 'user', content: option.label[lang], isQuickReply: true }])
    if (option.resolve) {
      addBotMessage(T.resolved[lang])
      awardTreat()
      setActiveFlow(null)
    } else if (option.escalate) {
      addBotMessage(T.escalated[lang])
      setActiveFlow(null)
    } else if (option.next) {
      const step = FLOWS[flowKey]?.[option.next]
      if (step) {
        setActiveFlow({ flow: flowKey, step: option.next })
        addBotMessage(step.message[lang])
      }
    }
  }, [lang, addBotMessage, awardTreat])

  const startFlow = useCallback((flowKey: string) => {
    const flow = FLOWS[flowKey]
    if (!flow) return
    setActiveFlow({ flow: flowKey, step: 'start' })
    addBotMessage(flow.start.message[lang])
  }, [lang, addBotMessage])

  const handleQuickAction = useCallback((action: string) => {
    const labels: Record<string, Record<Lang, string>> = {
      password: T.quickPassword, software: T.quickSoftware, hardware: T.quickHardware,
      human: T.quickHuman, catalog: T.quickCatalog, report: T.quickReport,
    }
    setMessages(prev => [...prev, { role: 'user', content: labels[action]?.[lang] ?? action, isQuickReply: true }])
    if (action === 'human') addBotMessage(T.humanFlow[lang])
    else if (action === 'catalog') setView('catalog')
    else if (action === 'report') {
      const msg = lang === 'fr' ? "Décrivez le problème et je créerai un ticket rapidement ! Dites-moi : quel est le problème, votre email, et votre site (Agen, Crick, Kinmel, Poland, Thirsk) ?" :
        lang === 'pl' ? "Opisz problem, a szybko utworzę zgłoszenie! Powiedz mi: jaki jest problem, Twój email i lokalizacja (Agen, Crick, Kinmel, Poland, Thirsk)?" :
        "Describe the issue and I'll create a ticket fast! Tell me: what's the problem, your email, and your site (Agen, Crick, Kinmel, Poland, Thirsk)? 🐾"
      addBotMessage(msg)
    }
    else startFlow(action)
  }, [lang, addBotMessage, startFlow])

  const handleServiceRequest = useCallback((item: ServiceItem) => {
    setView('chat')
    const msg = lang === 'fr' ? `Je voudrais demander : ${item.name}` :
      lang === 'pl' ? `Chciałbym zamówić: ${item.name}` :
      `I'd like to request: ${item.name}`
    setMessages(prev => [...prev, { role: 'user', content: msg, isQuickReply: true }])
    sendToAI(msg)
  }, [lang])

  const sendToAI = useCallback((text: string) => {
    setLoading(true)
    setProgressText(undefined)
    const kbResults = searchKB(text, lang)
    const kbContext = kbResults.map(e => ({ title: e.title[lang], body: e.body[lang] }))

    if (activeRequestRef.current) {
      removeHandler(activeRequestRef.current)
    }

    const requestId = wsSend(text, lang, kbContext, (data) => {
      const type = data.type as string

      if (type === 'progress') {
        setProgressText(data.detail as string)
      } else if (type === 'response') {
        const botMsg = data.message as string
        const ticketId = data.ticketId as number | undefined
        setLoading(false)
        setProgressText(undefined)
        addBotMessage(botMsg, ticketId)

        if (ticketId) {
          const subjectMatch = botMsg.match(new RegExp(`#${ticketId}[^\\n]*?(?:—|:|for)\\s*([^\\n.!]{5,60})`))
          trackTicket(ticketId, subjectMatch?.[1]?.trim())
        }

        const ticketMatches = [...botMsg.matchAll(/#(\d{4,6})/g)]
        for (const match of ticketMatches) {
          const id = parseInt(match[1])
          if (id !== ticketId) {
            trackTicket(id)
          }
        }

        removeHandler(requestId)
        activeRequestRef.current = null
      } else if (type === 'error') {
        setLoading(false)
        setProgressText(undefined)
        addBotMessage(T.errorMsg[lang])
        removeHandler(requestId)
        activeRequestRef.current = null
      }
    })

    activeRequestRef.current = requestId
  }, [lang, wsSend, removeHandler, addBotMessage, trackTicket])

  const sendMessage = useCallback(() => {
    const text = input.trim()
    if (!text || loading) return
    setInput('')
    setMessages(prev => [...prev, { role: 'user', content: text }])
    setShowPawSend(true)
    setTimeout(() => setShowPawSend(false), 600)
    playBork()
    setActiveFlow(null)
    sendToAI(text)
  }, [input, loading, sendToAI, playBork])

  const feedDobby = useCallback(() => {
    setDobbyAnim('eat')
    setTimeout(() => setDobbyAnim('idle'), 2000)
    const responses = T.feedResponses[lang]
    addBotMessage(responses[feedCount % responses.length])
    setFeedCount(prev => prev + 1)
  }, [lang, feedCount, addBotMessage])

  const currentFlowStep = activeFlow ? FLOWS[activeFlow.flow]?.[activeFlow.step] : null
  const showQuickReplies = !activeFlow && !loading && messages.length <= 2

  return (
    <>
      <style>{`
        @keyframes breathe { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.02); } }
        @keyframes wag { 0%, 100% { transform: rotate(0deg); } 25% { transform: rotate(15deg); } 75% { transform: rotate(-15deg); } }
        @keyframes blink { 0%, 94%, 100% { opacity: 0; } 96%, 98% { opacity: 1; } }
        @keyframes bounceGentle { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        @keyframes pawStep { 0%, 100% { transform: translateY(0) scale(1); opacity: 0.4; } 50% { transform: translateY(-3px) scale(1.2); opacity: 1; } }
        @keyframes confettiFall { 0% { transform: translateY(0) rotate(0deg); opacity: 1; } 100% { transform: translateY(100vh) rotate(720deg); opacity: 0; } }
        @keyframes pawSend { 0% { transform: translateY(0) scale(0.5); opacity: 0; } 40% { transform: translateY(-30px) scale(1); opacity: 1; } 100% { transform: translateY(-80px) scale(0.3); opacity: 0; } }
        @keyframes pulseRing { 0% { transform: scale(1); opacity: 0.5; } 100% { transform: scale(1.4); opacity: 0; } }
        @keyframes slideUp { from { transform: translateY(10px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        @keyframes expandPanel { from { transform: scale(0.8) translateY(20px); opacity: 0; } to { transform: scale(1) translateY(0); opacity: 1; } }
        @keyframes progressPulse { 0%, 100% { opacity: 0.7; } 50% { opacity: 1; } }
        .animate-breathe { animation: breathe 3s ease-in-out infinite; }
        .animate-wag { animation: wag 0.3s ease-in-out infinite; }
        .animate-blink rect { animation: blink 4s ease-in-out infinite; }
        .animate-bounce-gentle { animation: bounceGentle 0.5s ease-in-out 3; }
        .animate-paw-1 { animation: pawStep 1.2s ease-in-out infinite; }
        .animate-paw-2 { animation: pawStep 1.2s ease-in-out infinite 0.3s; }
        .animate-paw-3 { animation: pawStep 1.2s ease-in-out infinite 0.6s; }
        .animate-confetti-fall { animation: confettiFall 2.5s ease-in forwards; }
        .animate-paw-send { animation: pawSend 0.5s ease-out forwards; }
        .animate-pulse-ring { animation: pulseRing 2s ease-out infinite; }
        .animate-slide-up { animation: slideUp 0.3s ease-out forwards; }
        .animate-expand { animation: expandPanel 0.3s ease-out forwards; }
        .animate-progress-pulse { animation: progressPulse 1.5s ease-in-out infinite; }
        .msg-bubble { animation: slideUp 0.3s ease-out forwards; }
        .chat-panel { animation: expandPanel 0.3s ease-out forwards; }
        .chat-panel .prose-chat h1, .chat-panel .prose-chat h2, .chat-panel .prose-chat h3 { font-size: 0.9rem; font-weight: 700; margin: 8px 0 4px; color: #1a4d3c; }
        .chat-panel .prose-chat p { margin: 4px 0; }
        .chat-panel .prose-chat ul, .chat-panel .prose-chat ol { margin: 4px 0; padding-left: 18px; }
        .chat-panel .prose-chat li { margin: 2px 0; }
        .chat-panel .prose-chat strong { color: #1a4d3c; }
        .chat-panel .prose-chat a { color: #2d8a6e; text-decoration: underline; }
        .chat-panel .prose-chat code { background: rgba(26,77,60,0.1); padding: 1px 4px; border-radius: 3px; font-size: 0.85em; }
        .chat-panel .prose-chat table { border-collapse: collapse; margin: 6px 0; font-size: 0.8rem; width: 100%; }
        .chat-panel .prose-chat th, .chat-panel .prose-chat td { border: 1px solid rgba(26,77,60,0.2); padding: 3px 6px; text-align: left; }
        .chat-panel .prose-chat th { background: rgba(26,77,60,0.08); font-weight: 600; }
        .chat-panel .prose-chat hr { border: none; border-top: 1px solid rgba(26,77,60,0.15); margin: 8px 0; }
      `}</style>

      {celebration && <Celebration type={celebration} />}
      <PawSendAnimation show={showPawSend} />

      {/* Launcher */}
      {!isOpen && (
        <button onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 z-50 w-16 h-16 rounded-full bg-[#1a4d3c] shadow-lg hover:shadow-xl transition-all flex items-center justify-center cursor-pointer">
          <div className="absolute inset-0 rounded-full bg-[#1a4d3c] animate-pulse-ring" />
          <DobbyAvatar animate="idle" className="w-12 h-12 relative z-10" />
          {trackedTickets.length > 0 && (
            <div className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 rounded-full text-white text-[10px] flex items-center justify-center font-bold z-20">
              {trackedTickets.length}
            </div>
          )}
        </button>
      )}

      {/* Chat Panel */}
      {isOpen && (
        <div className="chat-panel fixed bottom-6 right-6 z-50 w-[420px] h-[640px] max-h-[85vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-[#1a4d3c]/10">
          {/* Header */}
          <div className="bg-[#1a4d3c] text-white px-3 py-2.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <DobbyAvatar animate={dobbyAnim} className="w-9 h-9" />
              <div>
                <h1 className="text-xs font-bold">{T.headerTitle[lang]}</h1>
                <div className="flex items-center gap-1">
                  <p className="text-[9px] text-white/50 italic">We create happiness</p>
                  <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-green-400' : 'bg-red-400'}`} title={connected ? 'Connected' : 'Reconnecting...'} />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-0.5 bg-white/15 rounded-full px-1.5 py-0.5 text-[10px]">
                <span>🦴</span><span>{treats}</span>
              </div>
              <button onClick={feedDobby} className="text-sm hover:scale-110 transition-transform cursor-pointer" title={T.feed[lang]}>🥣</button>
              <button onClick={() => setSoundOn(!soundOn)} className={`text-[10px] px-1 py-0.5 rounded cursor-pointer ${soundOn ? 'bg-white/20' : 'bg-white/5 opacity-60'}`}>
                {soundOn ? '🔊' : '🔇'}
              </button>
              <button onClick={() => setView(view === 'kb' ? 'chat' : 'kb')}
                className={`text-[10px] px-1 py-0.5 rounded cursor-pointer ${view === 'kb' ? 'bg-white/25' : 'bg-white/10 hover:bg-white/20'}`}>📚</button>
              <button onClick={() => setView(view === 'catalog' ? 'chat' : 'catalog')}
                className={`text-[10px] px-1 py-0.5 rounded cursor-pointer ${view === 'catalog' ? 'bg-white/25' : 'bg-white/10 hover:bg-white/20'}`}
                title={T.catalog[lang]}>📋</button>
              {trackedTickets.length > 0 && (
                <button onClick={() => setView(view === 'mytickets' ? 'chat' : 'mytickets')}
                  className={`text-[10px] px-1 py-0.5 rounded cursor-pointer relative ${view === 'mytickets' ? 'bg-white/25' : 'bg-white/10 hover:bg-white/20'}`}
                  title={T.myTickets[lang]}>
                  🎫
                  <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full text-[8px] flex items-center justify-center">{trackedTickets.length}</span>
                </button>
              )}
              <select value={lang} onChange={e => setLang(e.target.value as Lang)}
                className="bg-white/15 text-white text-[10px] rounded px-1 py-0.5 cursor-pointer border-none outline-none [&>option]:text-gray-900">
                <option value="en">EN</option><option value="fr">FR</option><option value="pl">PL</option>
              </select>
              <button onClick={() => setIsOpen(false)} className="text-white/70 hover:text-white text-sm leading-none cursor-pointer ml-0.5">✕</button>
            </div>
          </div>

          {/* Views */}
          {view === 'kb' ? (
            <KBView lang={lang} onClose={() => setView('chat')} />
          ) : view === 'catalog' ? (
            <CatalogView lang={lang} onClose={() => setView('chat')} onRequest={handleServiceRequest} />
          ) : view === 'mytickets' ? (
            <MyTicketsView lang={lang} tickets={trackedTickets} onClose={() => setView('chat')} />
          ) : (
            <>
              {/* Messages */}
              <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3 bg-gradient-to-b from-[#f5f9f7] to-white">
                {messages.map((msg, i) => (
                  <div key={i} className={`msg-bubble flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    {msg.role === 'bot' && <DobbyAvatar animate="idle" className="w-7 h-7 mr-2 mt-1 shrink-0" />}
                    <div className={`max-w-[80%] px-3 py-2 rounded-2xl text-[13px] leading-relaxed ${
                      msg.role === 'user'
                        ? msg.isQuickReply ? 'bg-[#1a4d3c]/10 text-[#1a4d3c] rounded-br-sm' : 'bg-[#1a4d3c] text-white rounded-br-sm'
                        : 'bg-white text-gray-800 shadow-sm border border-gray-100 rounded-bl-sm prose-chat'
                    }`}>
                      {msg.role === 'bot' ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown> : msg.content}
                    </div>
                  </div>
                ))}
                {loading && <ThinkingIndicator progressText={progressText} />}

                {/* Quick actions */}
                {showQuickReplies && (
                  <div className="flex flex-wrap gap-1.5 pt-2 animate-slide-up">
                    {(['password', 'hardware', 'report', 'catalog', 'software', 'human'] as const).map(action => {
                      const labels: Record<string, Record<Lang, string>> = {
                        password: T.quickPassword, software: T.quickSoftware, hardware: T.quickHardware,
                        human: T.quickHuman, catalog: T.quickCatalog, report: T.quickReport,
                      }
                      return (
                        <button key={action} onClick={() => handleQuickAction(action)}
                          className="text-[11px] px-2.5 py-1 rounded-full border border-[#1a4d3c]/30 text-[#1a4d3c] hover:bg-[#1a4d3c]/5 transition-colors cursor-pointer">
                          {labels[action][lang]}
                        </button>
                      )
                    })}
                  </div>
                )}

                {/* Flow options */}
                {currentFlowStep?.options && !loading && (
                  <div className="flex flex-wrap gap-1.5 pt-1 animate-slide-up">
                    {currentFlowStep.options.map((opt, i) => (
                      <button key={i} onClick={() => handleFlowOption(opt, activeFlow!.flow)}
                        className="text-[11px] px-2.5 py-1 rounded-full border border-[#2d8a6e]/40 text-[#1a4d3c] hover:bg-[#1a4d3c]/5 transition-colors cursor-pointer">
                        {opt.label[lang]}
                      </button>
                    ))}
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input */}
              <div className="flex items-center gap-2 px-3 py-2.5 border-t border-gray-100 bg-white shrink-0">
                <input type="text" value={input} onChange={e => setInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && sendMessage()}
                  placeholder={T.placeholder[lang]} disabled={loading}
                  className="flex-1 text-sm px-3 py-2 rounded-full bg-gray-50 border border-gray-200 outline-none focus:border-[#1a4d3c]/40 transition-colors disabled:opacity-50" />
                <button onClick={sendMessage} disabled={loading || !input.trim()}
                  className="w-9 h-9 rounded-full bg-[#1a4d3c] text-white flex items-center justify-center hover:bg-[#153f30] transition-colors disabled:opacity-40 cursor-pointer shrink-0">
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" /></svg>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </>
  )
}

export default App
