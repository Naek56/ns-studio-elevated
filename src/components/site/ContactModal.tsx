import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { X, ChevronLeft, ChevronRight, Check } from "lucide-react";

/*
  Prise de rendez-vous, dans la DA du site : noir #0F0F0F sur blanc neige
  #FFFAFA, Instrument Sans, la texture des lames de l'accueil sur la carte
  (styles .way-rdv-* dans index.css). Aucune couleur : le choix se lit en
  noir plein, l'erreur en noir appuyé, souligné.

  Le visiteur laisse son e-mail, choisit une date et un
  créneau, puis confirme. L'envoi passe par FormSubmit (aucun serveur requis) ;
  la toute première demande déclenche un mail de confirmation à cette adresse.
  ⚠️ L'adresse est visible dans le code du site.
*/
const CONTACT_EMAIL = "samsonnae10@gmail.com";

export function openContact() {
  window.dispatchEvent(new Event("way:openContact"));
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* créneaux proposés : 09:00 → 17:30, toutes les 30 minutes */
const SLOTS = Array.from({ length: 18 }, (_, i) => {
  const m = 9 * 60 + i * 30;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
});

const WEEKDAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const MONTHS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const sameDay = (a: Date | null, b: Date) => !!a && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export default function ContactModal() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [date, setDate] = useState<Date | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  const today = useMemo(() => startOfDay(new Date()), []);
  const [view, setView] = useState(() => ({ y: today.getFullYear(), m: today.getMonth() }));

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener("way:openContact", onOpen);
    return () => window.removeEventListener("way:openContact", onOpen);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    // Lenis fait défiler la page par programmation : overflow:hidden ne suffit
    // pas, il faut l'arrêter explicitement pendant l'ouverture de la fiche.
    const lenis = (window as unknown as { lenis?: { stop: () => void; start: () => void } }).lenis;
    if (!open) {
      root.style.overflow = "";
      document.body.style.overflow = "";
      lenis?.start();
      return;
    }
    root.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    lenis?.stop();
    /* Pas de son à l'ouverture. Un whoosh se déclenchait ici à chaque arrivée
       sur la prise de rendez-vous : un son qu'on n'a pas demandé, sur un écran
       qu'on vient d'ouvrir, et qui se répète à chaque aller-retour. Les sons
       qui restent sont tous des RÉPONSES à un geste — un tap sur un choix, le
       carillon d'un envoi réussi — jamais une annonce. */
    root.classList.add("modal-open"); // curseur natif visible sur le formulaire
    // masque la bannière cookies tant que la fiche est ouverte (elle la couvrait)
    window.dispatchEvent(new CustomEvent("way:modal", { detail: true }));
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    // bloque aussi la molette / le tactile qui ne visent pas la fiche
    const block = (e: Event) => { if (!(e.target as Element)?.closest?.("[data-modal-card]")) e.preventDefault(); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("wheel", block, { passive: false });
    window.addEventListener("touchmove", block, { passive: false });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", block);
      window.removeEventListener("touchmove", block);
      root.style.overflow = "";
      document.body.style.overflow = "";
      root.classList.remove("modal-open");
      lenis?.start();
      window.dispatchEvent(new CustomEvent("way:modal", { detail: false }));
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    window.setTimeout(() => {
      setStatus("idle"); setErrors({}); setEmail(""); setDate(null); setTime(null);
      setView({ y: today.getFullYear(), m: today.getMonth() });
    }, 350);
  };

  /* grille du mois affiché (semaine commençant le lundi) */
  const grid = useMemo(() => {
    const first = new Date(view.y, view.m, 1);
    const lead = (first.getDay() + 6) % 7;            // lundi = 0
    const days = new Date(view.y, view.m + 1, 0).getDate();
    const cells: (Date | null)[] = Array.from({ length: lead }, () => null);
    for (let d = 1; d <= days; d++) cells.push(new Date(view.y, view.m, d));
    return cells;
  }, [view]);

  // week-ends et jours passés : indisponibles
  const unavailable = (d: Date) => d < today || d.getDay() === 0 || d.getDay() === 6;
  const atFirstMonth = view.y === today.getFullYear() && view.m === today.getMonth();

  const move = (step: number) => {
    setView((v) => {
      const n = new Date(v.y, v.m + step, 1);
      return { y: n.getFullYear(), m: n.getMonth() };
    });
  };

  const pickDay = (d: Date) => {
    if (unavailable(d)) return;
    setDate(d);
    setErrors((e) => { const n = { ...e }; delete n.date; return n; });
  };
  const pickTime = (t: string) => {
    setTime(t);
    setErrors((e) => { const n = { ...e }; delete n.date; return n; });
  };

  const prettyDate = date
    ? date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })
    : null;

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (status === "sending") return;
    const e: Record<string, string> = {};
    if (!EMAIL_RE.test(email.trim())) e.email = "Adresse mail invalide";
    if (!date || !time) e.date = "Choisissez une date et un créneau";
    setErrors(e);
    if (Object.keys(e).length) return;

    setStatus("sending");
    try {
      const res = await fetch(`https://formsubmit.co/ajax/${CONTACT_EMAIL}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          Email: email,
          Date: prettyDate,
          Heure: time,
          _subject: `Nouveau rendez-vous — ${prettyDate} à ${time}`,
        }),
      });
      if (!res.ok) throw new Error("bad status");
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="way-rdv fixed inset-0 z-[110] flex items-center justify-center p-4"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
        >
          <div className="way-rdv-voile absolute inset-0" onClick={close} />

          <motion.div
            data-modal-card
            role="dialog"
            aria-modal="true"
            aria-label="Prendre rendez-vous"
            className="way-rdv-carte relative z-10 max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-3xl"
            initial={{ opacity: 0, y: 24, scale: 0.98, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: 24, scale: 0.98, filter: "blur(8px)" }}
            transition={{ duration: 0.45, ease: [0.22, 0.7, 0.2, 1] }}
          >
            <button onClick={close} aria-label="Fermer" className="way-rdv-fermer absolute right-5 top-5 z-20">
              <X className="h-5 w-5" />
            </button>

            {status === "sent" ? (
              <div className="relative flex flex-col items-center px-7 py-14 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#0F0F0F]">
                  <Check className="h-6 w-6 text-[#FFFAFA]" />
                </span>
                <h3 className="way-rdv-titre mt-6">rendez-vous demandé.</h3>
                <p className="way-rdv-doux mt-2 text-sm">
                  {prettyDate} à {time} — on vous confirme ça par mail très vite.
                </p>
                <button onClick={close} className="way-rdv-bouton mt-8">Fermer</button>
              </div>
            ) : (
              <form onSubmit={submit} noValidate className="relative">
                <div className="px-6 pt-6 sm:px-7">
                  <p className="way-rdv-surtitre">parlons de votre projet</p>
                  <h3 className="way-rdv-titre mt-1">
                    réservez un créneau. <span className="way-rdv-doux text-sm font-normal tracking-normal">30 min, en visio.</span>
                  </h3>
                </div>

                <div className="mt-5 grid gap-5 px-6 sm:grid-cols-[1fr_auto] sm:px-7">
                  {/* ── calendrier ── */}
                  <div>
                    <div className="flex items-center justify-between">
                      <button type="button" onClick={() => move(-1)} disabled={atFirstMonth}
                        aria-label="Mois précédent" className="way-rdv-fleche">
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <p className="text-sm font-semibold">{MONTHS[view.m]} {view.y}</p>
                      <button type="button" onClick={() => move(1)} aria-label="Mois suivant" className="way-rdv-fleche">
                        <ChevronRight className="h-5 w-5" />
                      </button>
                    </div>

                    <div className="mt-2 grid grid-cols-7 gap-1 text-center">
                      {WEEKDAYS.map((w) => (
                        <span key={w} className="way-rdv-doux py-0.5 text-[11px] font-medium">{w}</span>
                      ))}
                      {grid.map((d, i) =>
                        d === null ? <span key={`e${i}`} /> : (
                          <button
                            key={d.toISOString()}
                            type="button"
                            onClick={() => pickDay(d)}
                            disabled={unavailable(d)}
                            aria-label={d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
                            aria-pressed={sameDay(date, d)}
                            className={[
                              "way-rdv-jour",
                              sameDay(date, d) ? "way-rdv-choisi" : "",
                              !unavailable(d) && !sameDay(date, d) && sameDay(today, d) ? "way-rdv-aujourdhui" : "",
                            ].join(" ")}
                          >
                            {d.getDate()}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* ── créneaux ── */}
                  <div className="sm:w-[212px]">
                    <p className="way-rdv-doux mb-2 text-[11px] font-medium uppercase tracking-[0.16em]">Créneaux</p>
                    {/* grille : tous les créneaux visibles, aucun défilement */}
                    <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-3">
                      {SLOTS.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => pickTime(t)}
                          aria-pressed={time === t}
                          className={`way-rdv-creneau${time === t ? " way-rdv-choisi" : ""}`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* ── e-mail + confirmation, sur une seule ligne ── */}
                <div className="way-rdv-filet mt-5 px-6 pt-4 sm:px-7">
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); if (errors.email) setErrors((x) => { const n = { ...x }; delete n.email; return n; }); }}
                      placeholder="Votre e-mail"
                      aria-label="Votre e-mail"
                      aria-invalid={!!errors.email}
                      className={`way-rdv-champ w-full flex-1${errors.email ? " way-rdv-champ--erreur" : ""}`}
                    />
                    <button
                      type="submit"
                      disabled={status === "sending"}
                      className="way-rdv-bouton shrink-0"
                    >
                      {status === "sending" ? "Envoi…" : "Confirmer"}
                    </button>
                  </div>

                  <p className="way-rdv-doux mt-2.5 text-[12.5px]" aria-live="polite">
                    {errors.email ? (
                      <span className="way-rdv-erreur">{errors.email}</span>
                    ) : status === "error" ? (
                      <span className="way-rdv-erreur">Une erreur est survenue. Réessayez dans un instant.</span>
                    ) : date && time ? (
                      <>Rendez-vous le <span className="font-semibold text-[#0F0F0F]">{prettyDate}</span> à <span className="font-semibold text-[#0F0F0F]">{time}</span>.</>
                    ) : (
                      <span className={errors.date ? "way-rdv-erreur" : ""}>Choisissez une date et un créneau.</span>
                    )}
                  </p>
                </div>

                <p className="way-rdv-doux px-6 pb-5 pt-3 text-[0.68rem] leading-snug sm:px-7">
                  En confirmant, votre e-mail sert uniquement à organiser ce rendez-vous —{" "}
                  <Link to="/confidentialite" onClick={close} className="underline underline-offset-2 transition-colors hover:text-[#0F0F0F]">
                    confidentialité
                  </Link>.
                </p>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
