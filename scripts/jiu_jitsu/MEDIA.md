# Real photos and videos in the Jiu Jitsu course

`media.json` maps a move id to the real media shown in its "See it for real" step. `build.mjs` reads it.

## Videos

Embedded from YouTube (the privacy-enhanced player, loaded only when the reader taps play). Picked 2026-12-23.
Each was checked to exist, to allow embedding, to be playable without sign-in or age gate, and to match the move
by its title, channel, description and length.

**Every video listed here was then checked against its lesson by reading its full transcript** (2026-12-23): it
teaches the same move, nothing in the words breaks the course's safety rules for kids, and nothing is unsuitable
for an 8 year old. A `start` in `media.json` skips an intro or a plug. A transcript is words only: nobody has
watched the picture, so a parent should still watch each one once. Remove an entry from `media.json` and rebuild
to drop it. The full picks and backups are in `project_notes/home-scholar-app/jiu_jitsu_research/videos_*.json`.

| Move | Video | Channel | Length | Match |
|---|---|---|---|---|
| americana | [Gracie Insider January 2007 Technique of Month - Americana](https://www.youtube.com/watch?v=SlPrqwwiaOY) `SlPrqwwiaOY` | Gracie Jiu-jitsu Academy | 4:40 | 5 |
| armbar-guard | [BJJ For Beginners: How To Do An Armbar From Closed Guard](https://www.youtube.com/watch?v=VRYCMYJOn4g) `VRYCMYJOn4g` | Alliance Jiu Jitsu | Knoxville TN | 5:22 | 4 |
| back-breakfall | [Seated Break Fall by Deborah Gracie](https://www.youtube.com/watch?v=BLhqDMqVQqo) `BLhqDMqVQqo` | BJJ Fanatics | 1:58 | 5 |
| back-escape | [BJJ Fundamentals: Back Escape by Stephen Whittier](https://www.youtube.com/watch?v=h2VYrm85l9A) `h2VYrm85l9A` | BJJ Fanatics | 7:49 | 4 |
| back-roll | [How to Do the Backwards Shoulder Roll Safely in BJJ and Grappling](https://www.youtube.com/watch?v=iVOG3YyOrPQ) `iVOG3YyOrPQ` | Stephan Kesting | 2:24 | 5 |
| bridge | [Bridge Solo Drill](https://www.youtube.com/watch?v=4O6-xLJNYQo) `4O6-xLJNYQo` | Absolute MMA St Kilda - Melbourne | 3:44 | 5 |
| concept-elbows-in | [Elbows Tight - Concepts of Jiu Jitsu - Haven BJJ](https://www.youtube.com/watch?v=eX6JF1yY4tA) `eX6JF1yY4tA` | Haven BJJ | 6:31 | 4 |
| double-leg | [Double Leg Takedown Basics (Wrestling Fundamentals for MMA & BJJ)](https://www.youtube.com/watch?v=eKIHtN-p8Ng) `eKIHtN-p8Ng` | Kings MMA Austin | 1:56 | 4 |
| elbow-knee-escape | [Shrimp Elbow Escape from Mount - Brazilian Jiu-Jitsu for Kids](https://www.youtube.com/watch?v=vNFawo7P-vo) `vNFawo7P-vo` | Utopia Martial Arts | 4:22 | 4 |
| guard-open-kneeling | [DCJJ - Breaking the closed guard on the knees](https://www.youtube.com/watch?v=fsVX7eEe6oA) `fsVX7eEe6oA` | Dimitri Chrisos Jiu Jitsu Academy | 3:22 | 4 |
| guard-posture | [BJJ Basics Accelerator - Closed Guard - Top Goals](https://www.youtube.com/watch?v=CHaa09jlmRY) `CHaa09jlmRY` | Journey Brazilian Jiu Jitsu Academy | 3:17 | 4 |
| half-guard-recover | [BJJ Half Guard 101, How To Recover Closed Guard](https://www.youtube.com/watch?v=5Sd98SryeG4) `5Sd98SryeG4` | Training Jiu Jitsu | 2:20 | 4 |
| hip-throw | [O Goshi Judo Throw Tutorial | Major Hip Throw | Yellow Belt Throw Lesson 1](https://www.youtube.com/watch?v=SzvNadh7zMs) `SzvNadh7zMs` | Kodokwai Judo Club | 2:50 | 5 |
| kimura | [Kimura from Closed Guard by Roy Dean](https://www.youtube.com/watch?v=7lQ8eiYh-5w) `7lQ8eiYh-5w` | BJJ Fanatics | 7:26 | 5 |
| knee-cut-pass | [Learn the Basics: Knee Cut Across Pass](https://www.youtube.com/watch?v=Fpu31YNEj0w) `Fpu31YNEj0w` | Eduardo Fraga BJJ | 3:01 | 4 |
| osoto-gari | [How to do Osoto Gari](https://www.youtube.com/watch?v=ivz28GEBB8k) `ivz28GEBB8k` | Sampson Judo | 4:41 | 5 |
| pos-back-mount | [Back control](https://www.youtube.com/watch?v=YNhX_TOZUT8) `YNhX_TOZUT8` | Absolute MMA St Kilda - Melbourne | 6:00 | 4 |
| pos-mount | [Escaping The Mount](https://www.youtube.com/watch?v=45kbVdNfIbI) `45kbVdNfIbI` | Absolute MMA St Kilda - Melbourne | 8:37 | 4 |
| pos-turtle | [101 Turtle Position Fundamentals](https://www.youtube.com/watch?v=_Q8zH2_-X9o) `_Q8zH2_-X9o` | Drysdale Virtual BJJ Academy | 5:16 | 4 |
| scissor-sweep | [Gracie Barra Scottsdale: Scissor Sweep from Closed Guard - Week 1](https://www.youtube.com/watch?v=VIu4ByuOo3c) `VIu4ByuOo3c` | Gracie Barra Scottsdale | 1:35 | 5 |
| shrimp | [Hip out Drill](https://www.youtube.com/watch?v=8hi3cpzU3KQ) `8hi3cpzU3KQ` | Absolute MMA St Kilda - Melbourne | 2:22 | 5 |
| side-breakfall | [Yoko ukemi | Riki Judo Dojo](https://www.youtube.com/watch?v=yXR-1m-l7nA) `yXR-1m-l7nA` | Riki Judo Dojo | 5:42 | 4 |
| side-control-to-knees | [Side Control Escape - Underhook Go To Your Knees](https://www.youtube.com/watch?v=v7kmKKtBIpg) `v7kmKKtBIpg` | Mark Mullen Bjj | 3:06 | 4 |
| sprawl | [Wrestling Moves - Sprawl by Ben Askren](https://www.youtube.com/watch?v=J0kcsLXX1Ms) `J0kcsLXX1Ms` | BJJ Fanatics | 4:07 | 4 |
| stance | [BJJ Stance and Posture for Beginners | Jiu Jitsu Fundamentals](https://www.youtube.com/watch?v=navVO2rtovY) `navVO2rtovY` | Coach Nic G Jiu-Jitsu | 3:16 | 4 |

### Removed after the transcript check

Not shown in the course. Do not add one back without watching it.

| Move | Video id | Why |
|---|---|---|
| concept-posture | 64hLZiKSrYI | The posture teaching from 0:40 to about 3:35 fits the lesson well, but the 'stripper booty' line mid video is not something a parent wants an 8 year old to hear, and the embed cannot stop before it. |
| guard-break-posture | KJ5zWkGROM0 | The knees-high, pull-with-your-legs teaching from 0:00 to about 2:55 matches the lesson's key cue, but the following headbutt, broken nose and AIDS needles talk is street-fight and injury content unsuitable for kids. |
| headlock-escape | BKTLVBKy2VM | It is a headlock escape, but a different one from the lesson, and it uses pressure on the neck and mentions striking. A parent would object to the neck pressure for kids. |
| hold-mount | uUwx477ZKjQ | Same position but a different skill (crossface pressure against the elbow escape), taught through making the partner's face suffer, wrapped in a heavy sales pitch at both ends. |
| rear-naked-choke | N_rQ0kuir6E | The words teach seatbelt control and following a rolling partner to keep the back, not the rear naked choke. The choke may be shown in the picture, but nothing said teaches it, so it does not fit the choke lesson. |
| side-control-escape | -JdtL-dBP7k | It is a guard recovery from side control, but it tells kids to put the knee low across the belt, the exact mistake the lesson warns against, and talks about punches all the way through. |
| standing-headlock-defense | 0oEZsfDU0tE | The first 40 seconds match the lesson (grab the far arm, long leg behind, trip them down gently for a breakfall), but the escape that follows is hard forearm pressure into the neck, a clear safety conflict for kids. |
| technical-standup | Thp7ipnjyTI | The stand-up mechanics match the lesson (hand and opposite foot post, hips up, leg back, stand in base), but kicking runs through the whole lesson. Striking is not suitable for this kids' course. |
| toreando-pass | Bcdc55dVCw0 | This is a spider guard pass ('spider guard pass number two') that finishes with a toreando, not the basic bullfighter pass the lesson teaches, so it would confuse a white belt. |

### Taken out until checked

No transcript could be read for these (YouTube refused the request or the video has no captions), so they are
not shown. Each may be fine; check it before adding it back.

| Move | Video id | Title | Channel |
|---|---|---|---|
| armbar-mount | 6W5eTSsM6EY | BJJ For Beginners: How to Apply an Armbar from Mount Position | Alliance Jiu Jitsu / Knoxville TN |
| cross-collar-choke | Mo3sY5zqd8s | Jiu-Jitsu Fundamentals / Collar Chokes from the Mount & Closed Guard | Danny Fung |
| forward-roll | MJYYgqxkl5Q | The 3 Most Common Forward Shoulder Roll Mistakes | Stephan Kesting |
| hip-bump-sweep | K8N70M96reo | Hip Bump Sweep Tutorial / Powerful Closed Guard Sweep for BJJ Beginners | Gracie Barra Jiu-jitsu |
| hold-side-control | S3K16FFJCBM | Roger Gracie Shows How To Dominate With Side Control Fundamentals | FloGrappling |
| pos-closed-guard | 5F9DmyR1DrE | BJJ FUNDAMENTALS - The Guard Position Explained for Beginners | Gracie Barra Jiu-jitsu |
| pos-knee-on-belly | XdK0fI48r3I | Knee on Belly Escape: 2 Ways Out | ROYDEAN |
| pos-side-control | CA1uP2THJdY | Escaping Side Control | Absolute MMA St Kilda - Melbourne |
| pull-guard | JDJYWBbzspQ | BJJ for Beginners: How To Properly Pull Guard in Brazilian Jiu Jitsu (2020 Tutorial) | Alliance Jiu Jitsu / Knoxville TN |
| side-to-mount | aYZTcm5gUHo | Side Control to Full Mount - Beginner's Guide / BJJ Basics & Fundamental Technique | Gracie Barra Jiu-jitsu |
| take-the-back | 870SanfJTns | Jiu Jitsu Basics - Back Take vs Turtle | BJJ Fanatics |
| tap | vPXmHnB9nsY | Applying Submissions and When to Tap | Absolute MMA St Kilda - Melbourne |
| trap-and-roll | pDtpd1c2Bt0 | Trap and Roll with Ryron Gracie - Livingston County MI Level 1 GST | Gracie Jiu-Jitsu Keego Harbor |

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
| osoto-gari.jpg | [File:O-Soto-Gari.JPG](https://commons.wikimedia.org/wiki/File:O-Soto-Gari.JPG) | Showman | CC BY-SA 3.0 |
| back-breakfall.jpg | [File:EVD-judo-037.jpg](https://commons.wikimedia.org/wiki/File:EVD-judo-037.jpg) | Escuela Virtual de Deportes (Coldeportes, Colombia) | CC BY-SA 2.5 co |
| side-breakfall.jpg | [File:EVD-judo-044.jpg](https://commons.wikimedia.org/wiki/File:EVD-judo-044.jpg) | Escuela Virtual de Deportes (Coldeportes, Colombia) | CC BY-SA 2.5 co |
