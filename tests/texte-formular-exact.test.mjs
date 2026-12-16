// QA T23: microtextele formularului comun (ro.json, cheile `form.*`) sunt cele din ciorna `continut/contact.md`
// (lotul copywriterului extern v1.0 + G2). O mutație peste suita executantului a supraviețuit: „e-mail” schimbat în
// „email” în mesajul de eroare al adresei; nimic nu compara textul exact al erorilor, al etichetelor și al ajutoarelor.
// O editare aprobată a unui text cere actualizarea literalului de mai jos, împreună cu ciorna.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ro = JSON.parse(readFileSync(new URL('../src/i18n/ro.json', import.meta.url), 'utf8'));

const EXACT = {
  'form.titleContact': 'Despre ce vrei să discutăm?',
  'form.intro':
    'Spune-ne ce vrei să realizezi sau ce ai nevoie să afli. Dacă ai deja cerințe tehnice, le poți descrie direct. Putem porni și de la o descriere scurtă a proiectului, fără să alegi dinainte un serviciu.',
  'form.title': 'Să discutăm despre proiectul tău.',
  'form.nameLabel': 'Nume și prenume',
  'form.emailLabel': 'E-mail',
  'form.phoneLabel': 'Telefon',
  'form.phoneHelp': 'De exemplu, 0722 123 456 sau +40 722 123 456. Acceptăm și numere internaționale.',
  'form.interestLabel': 'Ce te interesează?',
  'form.interestOferta': 'Un proiect sau o nevoie tehnică',
  'form.interestEducatie': 'Activități educaționale',
  'form.interestColaborare': 'Colaborare',
  'form.interestAltceva': 'Altă întrebare',
  'form.interestOfertaHelp': 'Descrie ce vrei să realizezi, indiferent dacă știi deja ce serviciu îți trebuie.',
  'form.interestEducatieHelp':
    'Pentru școli, clase sau grupuri interesate de activități practice. Discuția o începe un adult: profesor, reprezentant al școlii sau părinte.',
  'form.interestColaborareHelp': 'Pentru parteneriate cu școli, autorități locale, organizații comunitare sau companii din domeniu.',
  'form.interestAltcevaHelp': 'Spune-ne pe scurt despre ce ai vrea să discutăm.',
  'form.serviceLabel': 'Domeniul proiectului',
  'form.serviceNuStiu': 'Nu știu încă sau am nevoie de mai multe servicii',
  'form.serviceArhitecturaHelp':
    'Planuri ale clădirii existente (releveu), scanare 3D și date pentru proiectare. Proiectare în colaborare cu un arhitect cu drept de semnătură.',
  'form.serviceTopografieHelp':
    'Ridicări topografice, măsurători prin satelit, scanare 3D și investigații cu georadarul. Cadastru în colaborare cu un specialist autorizat ANCPI.',
  'form.serviceNuStiuHelp': 'Descrie proiectul sau problema. Clarificăm împreună ce informații sunt necesare.',
  'form.messageHelpProject':
    'Spune-ne ce vrei să realizezi sau ce problemă întâmpini. Dacă le cunoști, menționează localitatea, documentele existente, rezultatele de care ai nevoie și termenul dorit. Poți descrie direct cerințele tehnice; detaliile pe care nu le cunoști încă le clarificăm împreună.',
  'form.messageHelpEducation':
    'Pentru activitățile educaționale, spune-ne numărul aproximativ de participanți și intervalul de vârstă. {strong}Nu include nume sau alte date personale ale copiilor.{/strong}',
  'form.companyLabel': 'Companie sau organizație',
  'form.submit': 'Trimite mesajul',
  'form.submitting': 'Se trimite…',
  'form.antiSpamChecking': 'Verificare de securitate…',
  'form.previewNothingSent': 'TEST: nimic nu a fost trimis.',
  'form.errorName': 'Completează numele și prenumele, în maximum 120 de caractere. Dacă ai copiat textul, încearcă să îl scrii direct în câmp.',
  'form.errorEmail': 'Introdu o adresă de e-mail validă.',
  'form.errorPhone':
    'Introdu un număr de telefon cu 6–15 cifre. Pentru numerele din afara României, include prefixul internațional (de exemplu, +44). Poți și să lași câmpul gol.',
  'form.errorInterest': 'Alege subiectul mesajului.',
  'form.errorMessage': 'Scrie un mesaj de maximum 2.000 de caractere.',
  'form.errorMessageChars': 'Mesajul conține caractere neacceptate. Încearcă să îl rescrii direct în formular.',
  'form.errorCompany': 'Introdu o denumire de maximum 200 de caractere. Dacă ai copiat textul, încearcă să îl scrii direct în câmp.',
  'form.errorGdpr': 'Este necesar acordul pentru prelucrarea datelor.',
  'form.errorRate': 'Am primit mai multe solicitări de pe această rețea. Încearcă din nou peste puțin timp sau scrie-ne la {mail}.',
  'form.errorTechnical': 'Mesajul nu a putut fi trimis. Te rugăm să ne scrii la {mail}.',
  'form.errorCaptcha': 'Verificarea de securitate nu a reușit. Încearcă din nou sau scrie-ne la {mail}.',
  'form.successTitle': 'Mesajul a fost trimis.',
  'form.successBody':
    'Îți mulțumim că ne-ai scris. Îți răspundem în cel mult două zile lucrătoare, la adresa de e-mail indicată, pentru a clarifica solicitarea și următorul pas.',
  'form.gdprConsent':
    'Sunt de acord ca {firm} să folosească datele din formular ca să mă contacteze în legătură cu cererea mea. Pot retrage acordul oricând, la {link}{mail}{/link}.',
  'form.gdprPolicyLead': 'Cum folosim datele:',
  'form.gdprPolicyLink': 'Politica de confidențialitate',
};

for (const [key, expected] of Object.entries(EXACT)) {
  test(`T23 formular: ${key} e textul din ciorna Contact`, () => {
    assert.equal(ro[key], expected);
  });
}
