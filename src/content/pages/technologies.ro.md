---
title: "Tehnologii: scaner SLAM, georadar, GNSS și robot | SAS 360"
description: "Cu ce lucrăm la SAS 360, în Satu Mare: scaner laser SLAM, receptor GNSS RTK, georadar VIY5-300 și robotul Unitree Go2. Ce face fiecare și ce limite are."
slug: "tehnologii"
sursa: derivat
stare: aprobat
aprobatLa: 2026-12-18
---

# Echipamentele cu care lucrăm

La SAS 360, în Satu Mare, lucrăm cu echipamente proprii: un scaner laser portabil SHARE SLAM, un receptor GNSS RTK cu senzor de înclinare, camere și distomat laser și un georadar VIY5-300 pe căruciorul Cart-46. Le folosim în serviciile de arhitectură și de topografie. Pentru demonstrații și cercetare avem și un robot patruped Unitree Go2.

Alegem metoda în funcție de informațiile de care ai nevoie și îți explicăm ce poate arăta și ce limite are. Toate cele patru echipamente le-am prezentat la workshopul gratuit din 11 decembrie 2026, la Camera de Comerț din Satu Mare. Mai jos afli, pentru fiecare, la ce îl folosim, cum funcționează și ce nu poate face.

## Scaner laser portabil SHARE SLAM {#scaner-slam}

**La ce îl folosim.** Documentăm în 3D clădiri existente, construcții și terenuri. Din datele scanate realizăm relevee: planuri, secțiuni și fațade ale clădirii așa cum este azi.

**Cum funcționează.** Scanerul măsoară cu laserul suprafețele din jur în timp ce parcurgem clădirea cu el în mână. SLAM înseamnă că aparatul își calculează poziția în timp ce construiește harta spațiului, deci nu trebuie mutat de pe un trepied pe altul. Rezultatul este un nor de puncte: o reprezentare digitală formată din puncte măsurate în spațiu.

**Limite.** Scanerul înregistrează doar suprafețele vizibile: zonele ascunse de mobilier, finisaje sau plafoane false nu pot fi măsurate direct. Unele spații cer trasee suplimentare de scanare, iar suprafețele foarte închise la culoare sau lucioase pot da date incomplete.

## Receptor GNSS RTK cu senzor de înclinare, camere și distomat laser {#receptor-gnss}

**La ce îl folosim.** Pentru ridicări topografice: măsurăm coordonatele și cotele punctelor din teren.

**Cum funcționează.** GNSS înseamnă sistemele de navigație prin satelit, inclusiv GPS. RTK adaugă corecții în timp real de la o stație de referință, care îmbunătățesc precizia poziției.

Senzorul de înclinare (IMU) ne permite să măsurăm și când jalonul, tija pe care stă receptorul, e înclinat. Distomatul laser măsoară distanța cu un fascicul laser. Împreună cu camerele, ne ajută să măsurăm puncte greu accesibile, inclusiv fără să așezăm jalonul direct pe punct, în funcție de configurație și de condițiile de lucru.

**Limite.** Precizia depinde de sateliții disponibili și de poziția lor, de obstacole precum clădirile și copacii, de reflexiile semnalului și de distanța față de stația de referință.

## Georadar VIY5-300 pe căruciorul Cart-46 {#georadar}

**La ce îl folosim.** Căutăm indicii despre ce se află sub suprafață, fără săpătură: conducte, cabluri și alte rețele îngropate, goluri în sol, fundații și subsoluri.

**Cum funcționează.** Georadarul (GPR) trimite impulsuri electromagnetice în sol și înregistrează reflexiile de la limitele dintre materiale diferite. Căruciorul are un odometru, care măsoară distanța parcursă, ca fiecare semnal să fie legat de locul în care a fost înregistrat. Datele înregistrate le prelucrăm și le interpretăm.

**Limite.** Georadarul poate investiga până la 8 metri, după datele producătorului. Adâncimea reală depinde de sol și scade în solurile argiloase. Aparatul înregistrează reflexii și nu identifică direct obiectele: rezultatul e o interpretare, care poate cere verificări suplimentare și nu garantează că sunt găsite toate rețelele.

## Robotul patruped Unitree Go2 {#robot-go2}

Unitree Go2 este un robot cu patru picioare, pe care producătorul îl numește și „câine robot”.

**La ce îl folosim.** În demonstrații și în cercetare: explorăm ce poate face robotica în mediul construit. Nu e un serviciu pe care îl vindem.

**Cum funcționează.** Robotul are un senzor LiDAR, care măsoară distanța până la obiectele din jur cu impulsuri laser, și o cameră cu unghi larg. Datele de la senzori îl ajută să recunoască terenul și să ocolească obstacolele.

**Limite.** După producător, o baterie ține aproximativ 1–4 ore, în funcție de versiune. Tot producătorul precizează că o parte dintre funcții se realizează cu un operator sau prin programare suplimentară.

Școlile și grupurile din comunitate ne pot contacta pentru a discuta despre activități educaționale viitoare.

## Nu știi ce metodă ți se potrivește? {#alege-metoda}

Descrie-ne proiectul: nu trebuie să știi dinainte metoda sau echipamentul. Stabilim împreună ce date îți trebuie și îți explicăm ce poate arăta fiecare metodă.
