# Real photos and videos in the Jiu Jitsu course

`media.json` maps a move id to the real media shown in its "See it for real" step. `build.mjs` reads it.

## Videos

Embedded from YouTube (the privacy-enhanced player, loaded only when the reader taps play). Picked 2026-12-23.
Each was checked to exist, to allow embedding, to be playable without sign-in or age gate, and to match the move
by its title, channel, description and length. **Nobody watched them for this course.** A parent should watch
each one once; remove an entry from `media.json` and rebuild to drop it. Match is 4 or 5 of 5 (lower ones were
left out). The full picks, including the ones left out and backups, are in
`project_notes/home-scholar-app/jiu_jitsu_research/videos_*.json`.

| Move | Video | Channel | Length | Match |
|---|---|---|---|---|
| americana | [Gracie Insider January 2007 Technique of Month - Americana](https://www.youtube.com/watch?v=SlPrqwwiaOY) `SlPrqwwiaOY` | Gracie Jiu-jitsu Academy | 4:40 | 5 |
| armbar-guard | [BJJ For Beginners: How To Do An Armbar From Closed Guard](https://www.youtube.com/watch?v=VRYCMYJOn4g) `VRYCMYJOn4g` | Alliance Jiu Jitsu | Knoxville TN | 5:22 | 4 |
| armbar-mount | [BJJ For Beginners: How to Apply an Armbar from Mount Position](https://www.youtube.com/watch?v=6W5eTSsM6EY) `6W5eTSsM6EY` | Alliance Jiu Jitsu | Knoxville TN | 5:39 | 4 |
| back-breakfall | [Seated Break Fall by Deborah Gracie](https://www.youtube.com/watch?v=BLhqDMqVQqo) `BLhqDMqVQqo` | BJJ Fanatics | 1:58 | 5 |
| back-escape | [BJJ Fundamentals: Back Escape by Stephen Whittier](https://www.youtube.com/watch?v=h2VYrm85l9A) `h2VYrm85l9A` | BJJ Fanatics | 7:49 | 4 |
| back-roll | [How to Do the Backwards Shoulder Roll Safely in BJJ and Grappling](https://www.youtube.com/watch?v=iVOG3YyOrPQ) `iVOG3YyOrPQ` | Stephan Kesting | 2:24 | 5 |
| bridge | [Bridge Solo Drill](https://www.youtube.com/watch?v=4O6-xLJNYQo) `4O6-xLJNYQo` | Absolute MMA St Kilda - Melbourne | 3:44 | 5 |
| concept-elbows-in | [Elbows Tight - Concepts of Jiu Jitsu - Haven BJJ](https://www.youtube.com/watch?v=eX6JF1yY4tA) `eX6JF1yY4tA` | Haven BJJ | 6:31 | 4 |
| concept-posture | [How to Stay Safe & Postured in Closed Guard](https://www.youtube.com/watch?v=64hLZiKSrYI) `64hLZiKSrYI` | fightTIPS | 6:53 | 4 |
| cross-collar-choke | [Jiu-Jitsu Fundamentals | Collar Chokes from the Mount & Closed Guard](https://www.youtube.com/watch?v=Mo3sY5zqd8s) `Mo3sY5zqd8s` | Danny Fung | 6:40 | 4 |
| double-leg | [Double Leg Takedown Basics (Wrestling Fundamentals for MMA & BJJ)](https://www.youtube.com/watch?v=eKIHtN-p8Ng) `eKIHtN-p8Ng` | Kings MMA Austin | 1:56 | 4 |
| elbow-knee-escape | [Shrimp Elbow Escape from Mount - Brazilian Jiu-Jitsu for Kids](https://www.youtube.com/watch?v=vNFawo7P-vo) `vNFawo7P-vo` | Utopia Martial Arts | 4:22 | 4 |
| forward-roll | [The 3 Most Common Forward Shoulder Roll Mistakes](https://www.youtube.com/watch?v=MJYYgqxkl5Q) `MJYYgqxkl5Q` | Stephan Kesting | 3:58 | 4 |
| guard-break-posture | [How to Break Posture in Closed Guard](https://www.youtube.com/watch?v=KJ5zWkGROM0) `KJ5zWkGROM0` | Stephan Kesting | 4:30 | 4 |
| guard-open-kneeling | [DCJJ - Breaking the closed guard on the knees](https://www.youtube.com/watch?v=fsVX7eEe6oA) `fsVX7eEe6oA` | Dimitri Chrisos Jiu Jitsu Academy | 3:22 | 4 |
| guard-posture | [BJJ Basics Accelerator - Closed Guard - Top Goals](https://www.youtube.com/watch?v=CHaa09jlmRY) `CHaa09jlmRY` | Journey Brazilian Jiu Jitsu Academy | 3:17 | 4 |
| half-guard-recover | [BJJ Half Guard 101, How To Recover Closed Guard](https://www.youtube.com/watch?v=5Sd98SryeG4) `5Sd98SryeG4` | Training Jiu Jitsu | 2:20 | 4 |
| headlock-escape | [How to escape the Headlock using frames](https://www.youtube.com/watch?v=BKTLVBKy2VM) `BKTLVBKy2VM` | Eddie Kone Academy Of Jiu-Jitsu | 4:16 | 4 |
| hip-bump-sweep | [Hip Bump Sweep Tutorial | Powerful Closed Guard Sweep for BJJ Beginners](https://www.youtube.com/watch?v=K8N70M96reo) `K8N70M96reo` | Gracie Barra Jiu-jitsu | 2:14 | 5 |
| hip-throw | [O Goshi Judo Throw Tutorial | Major Hip Throw | Yellow Belt Throw Lesson 1](https://www.youtube.com/watch?v=SzvNadh7zMs) `SzvNadh7zMs` | Kodokwai Judo Club | 2:50 | 5 |
| hold-mount | [How To Not Lose The Mount In Brazilian Jiu Jitsu by Bernardo Faria](https://www.youtube.com/watch?v=uUwx477ZKjQ) `uUwx477ZKjQ` | Bernardo Faria BJJ Fanatics | 8:23 | 4 |
| hold-side-control | [Roger Gracie Shows How To Dominate With Side Control Fundamentals](https://www.youtube.com/watch?v=S3K16FFJCBM) `S3K16FFJCBM` | FloGrappling | 6:12 | 4 |
| kimura | [Kimura from Closed Guard by Roy Dean](https://www.youtube.com/watch?v=7lQ8eiYh-5w) `7lQ8eiYh-5w` | BJJ Fanatics | 7:26 | 5 |
| knee-cut-pass | [Learn the Basics: Knee Cut Across Pass](https://www.youtube.com/watch?v=Fpu31YNEj0w) `Fpu31YNEj0w` | Eduardo Fraga BJJ | 3:01 | 4 |
| osoto-gari | [How to do Osoto Gari](https://www.youtube.com/watch?v=ivz28GEBB8k) `ivz28GEBB8k` | Sampson Judo | 4:41 | 5 |
| pos-back-mount | [Back control](https://www.youtube.com/watch?v=YNhX_TOZUT8) `YNhX_TOZUT8` | Absolute MMA St Kilda - Melbourne | 6:00 | 4 |
| pos-closed-guard | [BJJ FUNDAMENTALS - The Guard Position Explained for Beginners](https://www.youtube.com/watch?v=5F9DmyR1DrE) `5F9DmyR1DrE` | Gracie Barra Jiu-jitsu | 1:28 | 4 |
| pos-knee-on-belly | [Knee on Belly Escape: 2 Ways Out](https://www.youtube.com/watch?v=XdK0fI48r3I) `XdK0fI48r3I` | ROYDEAN | 4:08 | 4 |
| pos-mount | [Escaping The Mount](https://www.youtube.com/watch?v=45kbVdNfIbI) `45kbVdNfIbI` | Absolute MMA St Kilda - Melbourne | 8:37 | 4 |
| pos-side-control | [Escaping Side Control](https://www.youtube.com/watch?v=CA1uP2THJdY) `CA1uP2THJdY` | Absolute MMA St Kilda - Melbourne | 9:48 | 4 |
| pos-turtle | [101 Turtle Position Fundamentals](https://www.youtube.com/watch?v=_Q8zH2_-X9o) `_Q8zH2_-X9o` | Drysdale Virtual BJJ Academy | 5:16 | 4 |
| pull-guard | [BJJ for Beginners: How To Properly Pull Guard in Brazilian Jiu Jitsu (2020 Tutorial)](https://www.youtube.com/watch?v=JDJYWBbzspQ) `JDJYWBbzspQ` | Alliance Jiu Jitsu | Knoxville TN | 2:48 | 4 |
| rear-naked-choke | [Seatbelt Control, Taking the Back, Rear Naked Choke](https://www.youtube.com/watch?v=N_rQ0kuir6E) `N_rQ0kuir6E` | MGInActionOnline | 6:37 | 4 |
| scissor-sweep | [Gracie Barra Scottsdale: Scissor Sweep from Closed Guard - Week 1](https://www.youtube.com/watch?v=VIu4ByuOo3c) `VIu4ByuOo3c` | Gracie Barra Scottsdale | 1:35 | 5 |
| shrimp | [Hip out Drill](https://www.youtube.com/watch?v=8hi3cpzU3KQ) `8hi3cpzU3KQ` | Absolute MMA St Kilda - Melbourne | 2:22 | 5 |
| side-breakfall | [Yoko ukemi | Riki Judo Dojo](https://www.youtube.com/watch?v=yXR-1m-l7nA) `yXR-1m-l7nA` | Riki Judo Dojo | 5:42 | 4 |
| side-control-escape | [Gracie Insider April Technique of the Month](https://www.youtube.com/watch?v=-JdtL-dBP7k) `-JdtL-dBP7k` | Gracie Jiu-jitsu Academy | 7:13 | 5 |
| side-control-to-knees | [Side Control Escape - Underhook Go To Your Knees](https://www.youtube.com/watch?v=v7kmKKtBIpg) `v7kmKKtBIpg` | Mark Mullen Bjj | 3:06 | 4 |
| side-to-mount | [Side Control to Full Mount - Beginner's Guide | BJJ Basics & Fundamental Technique](https://www.youtube.com/watch?v=aYZTcm5gUHo) `aYZTcm5gUHo` | Gracie Barra Jiu-jitsu | 3:39 | 4 |
| sprawl | [Wrestling Moves - Sprawl by Ben Askren](https://www.youtube.com/watch?v=J0kcsLXX1Ms) `J0kcsLXX1Ms` | BJJ Fanatics | 4:07 | 4 |
| stance | [BJJ Stance and Posture for Beginners | Jiu Jitsu Fundamentals](https://www.youtube.com/watch?v=navVO2rtovY) `navVO2rtovY` | Coach Nic G Jiu-Jitsu | 3:16 | 4 |
| standing-headlock-defense | [Standing Headlock Defense to Rear Trip Takedown | Intro to Self Defense | Procel BJJ](https://www.youtube.com/watch?v=0oEZsfDU0tE) `0oEZsfDU0tE` | Procel Brazilian Jiu-Jitsu | 1:20 | 4 |
| take-the-back | [Jiu Jitsu Basics - Back Take vs Turtle](https://www.youtube.com/watch?v=870SanfJTns) `870SanfJTns` | BJJ Fanatics | 1:22 | 4 |
| tap | [Applying Submissions and When to Tap](https://www.youtube.com/watch?v=vPXmHnB9nsY) `vPXmHnB9nsY` | Absolute MMA St Kilda - Melbourne | 3:10 | 4 |
| technical-standup | [BJJ Self Defense Lesson 4: The Technical Standup](https://www.youtube.com/watch?v=Thp7ipnjyTI) `Thp7ipnjyTI` | Stephan Kesting | 3:33 | 5 |
| toreando-pass | [Toreando Pass by Kyle Sleeman](https://www.youtube.com/watch?v=Bcdc55dVCw0) `Bcdc55dVCw0` | BJJ Fanatics | 2:30 | 4 |
| trap-and-roll | [Trap and Roll with Ryron Gracie - Livingston County MI Level 1 GST](https://www.youtube.com/watch?v=pDtpd1c2Bt0) `pDtpd1c2Bt0` | Gracie Jiu-Jitsu Keego Harbor | 7:35 | 4 |

## Photos

Real photographs from Wikimedia Commons, resized to 1000 px, in `public/content/jiu-jitsu/photos/`. Only public
domain, CC BY and CC BY-SA photos are used, unmodified apart from resizing; each is credited under the picture.
CC BY-SA photos stay under that license. The full list of candidates, including ones not used and what each
shows, is in `project_notes/home-scholar-app/jiu_jitsu_research/photos.json`.

| File | Source | Author | License |
|---|---|---|---|
| closed-guard.jpg | [File:Brazilian Jiu-jitsu-Closed guard.jpg](https://commons.wikimedia.org/wiki/File:Brazilian_Jiu-jitsu-Closed_guard.jpg) | MartialArtsNomad.com | CC BY 2.0 |
| closed-guard-above.jpg | [File:Megaton Dias Seminar 15.jpg](https://commons.wikimedia.org/wiki/File:Megaton_Dias_Seminar_15.jpg) | MartialArtsNomad.com | CC BY 2.0 |
| guard-posture.jpg | [File:Jiu-jitsu Manfredi.jpg](https://commons.wikimedia.org/wiki/File:Jiu-jitsu_Manfredi.jpg) | Nacalia | CC BY-SA 4.0 |
| half-guard.jpg | [File:BJJ-half guard.jpg](https://commons.wikimedia.org/wiki/File:BJJ-half_guard.jpg) | parhessiastes | CC BY-SA 2.0 |
| side-control.jpg | [File:USMC-090805-M-5021B-025.jpg](https://commons.wikimedia.org/wiki/File:USMC-090805-M-5021B-025.jpg) | U.S. Marine Corps photo 090805-M-5021B-025 | Public domain |
| knee-on-belly.jpg | [File:Andre Montiero and Daniel Duron, both instructors at Carlson Gracie Texas Brazilian Jui Jitsu Academy, give a martial arts demonstration to U.S. Soldiers assigned to U.S. Army South during a Hispanic Heritage 111011-A-GG454-016.jpg](https://commons.wikimedia.org/wiki/File:Andre_Montiero_and_Daniel_Duron,_both_instructors_at_Carlson_Gracie_Texas_Brazilian_Jui_Jitsu_Academy,_give_a_martial_arts_demonstration_to_U.S._Soldiers_assigned_to_U.S._Army_South_during_a_Hispanic_Heritage_111011-A-GG454-016.jpg) | Sgt. Tamika Exom, U.S. Army | Public domain |
| mount.jpg | [File:Royce Gracie Seminar 2011 Armbar 01.jpg](https://commons.wikimedia.org/wiki/File:Royce_Gracie_Seminar_2011_Armbar_01.jpg) | MartialArtsNomad.com | CC BY 2.0 |
| mount-above.jpg | [File:US Navy 100625-N-9643W-448 Senior Chief Gunner's Mate Edward Middendorf, from New York, explains basic takedown techniques to El Salvadorian sailor.jpg](https://commons.wikimedia.org/wiki/File:US_Navy_100625-N-9643W-448_Senior_Chief_Gunner%27s_Mate_Edward_Middendorf,_from_New_York,_explains_basic_takedown_techniques_to_El_Salvadorian_sailor.jpg) | Kim Williams, U.S. Navy | Public domain |
| back-mount.jpg | [File:Royce Gracie Demonstration 002.jpg](https://commons.wikimedia.org/wiki/File:Royce_Gracie_Demonstration_002.jpg) | MartialArtsNomad.com | CC BY 2.0 |
| back-mount-above.jpg | [File:Taking the back (4672727050).jpg](https://commons.wikimedia.org/wiki/File:Taking_the_back_(4672727050).jpg) | Mark Bonica | CC BY 2.0 |
| turtle.jpg | [File:Beyond the Mat- Brazilian Jiu-Jitsu Strengthens Readiness at Guantanamo Bay (9802852).jpg](https://commons.wikimedia.org/wiki/File:Beyond_the_Mat-_Brazilian_Jiu-Jitsu_Strengthens_Readiness_at_Guantanamo_Bay_(9802852).jpg) | Lt. Brian Gluckman, U.S. Navy | Public domain |
| toreando.jpg | [File:Megaton Dias Seminar 07.jpg](https://commons.wikimedia.org/wiki/File:Megaton_Dias_Seminar_07.jpg) | MartialArtsNomad.com | CC BY 2.0 |
| headlock.jpg | [File:Judocas practicando técnicas de control latero costal (Kuzure Kesa Gatame) durante un entrenamiento de judo ,La Paz -Bolivia.jpg](https://commons.wikimedia.org/wiki/File:Judocas_practicando_t%C3%A9cnicas_de_control_latero_costal_(Kuzure_Kesa_Gatame)_durante_un_entrenamiento_de_judo_,La_Paz_-Bolivia.jpg) | Norkiña | CC BY-SA 4.0 |
| kimura.jpg | [File:Brazilian Jiu-jitsu Kimura lock from guard.jpg](https://commons.wikimedia.org/wiki/File:Brazilian_Jiu-jitsu_Kimura_lock_from_guard.jpg) | PFC Linsey Williams, U.S. Army | Public domain |
| armbar-mount.jpg | [File:Royce Gracie Seminar 2011 Armbar 06.jpg](https://commons.wikimedia.org/wiki/File:Royce_Gracie_Seminar_2011_Armbar_06.jpg) | MartialArtsNomad.com | CC BY 2.0 |
| armbar-guard.jpg | [File:Armbar - Submission grappling kids at 2010 Western Canadian Martial Arts Championships.jpg](https://commons.wikimedia.org/wiki/File:Armbar_-_Submission_grappling_kids_at_2010_Western_Canadian_Martial_Arts_Championships.jpg) | MartialArtsNomad.com | CC BY 2.0 |
| rear-naked-choke.jpg | [File:Security Forces training - Combat techniques 230216-F-OC707-0103.jpg](https://commons.wikimedia.org/wiki/File:Security_Forces_training_-_Combat_techniques_230216-F-OC707-0103.jpg) | Samuel King Jr., U.S. Air Force | Public domain |
| grips.jpg | [File:Little girls and Judo.jpg](https://commons.wikimedia.org/wiki/File:Little_girls_and_Judo.jpg) | Marjon from The Hague, Netherlands | CC BY 2.0 |
| sprawl.jpg | [File:USMC grappling sprawl.jpg](https://commons.wikimedia.org/wiki/File:USMC_grappling_sprawl.jpg) | Cpl. Thomas A. Bricker, U.S. Marine Corps | Public domain |
| double-leg.jpg | [File:Marines participate in Marine Corps Martial Arts Program workshop (9564277).jpg](https://commons.wikimedia.org/wiki/File:Marines_participate_in_Marine_Corps_Martial_Arts_Program_workshop_(9564277).jpg) | Cpl. Elijah Murphy, U.S. Marine Corps | Public domain |
| osoto-gari.jpg | [File:O-Soto-Gari.JPG](https://commons.wikimedia.org/wiki/File:O-Soto-Gari.JPG) | Showman | CC BY-SA 3.0 |
| back-breakfall.jpg | [File:EVD-judo-037.jpg](https://commons.wikimedia.org/wiki/File:EVD-judo-037.jpg) | Escuela Virtual de Deportes (Coldeportes, Colombia) | CC BY-SA 2.5 co |
| side-breakfall.jpg | [File:EVD-judo-044.jpg](https://commons.wikimedia.org/wiki/File:EVD-judo-044.jpg) | Escuela Virtual de Deportes (Coldeportes, Colombia) | CC BY-SA 2.5 co |
