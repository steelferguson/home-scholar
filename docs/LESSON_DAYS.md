# Choosing lessons by day

Open Parent → Plan, edit the child's plan and choose a day under **Lessons by day**. Each day has its own checkboxes. Save once after setting all seven days. The numbers are scheduled slots. Optional checks, reviews and courses without lessons may reduce the actual total. Existing days stay intact unless the parent explicitly rebuilds today.

A slot with no `config.iso_days` runs every day. Otherwise its list contains ISO weekday numbers from Monday (1) through Sunday (7). The day builder filters before numbering and matching retained work. The original template position still identifies each slot. Payment, sequence and progress rules remain in the database. The weekly printout includes Saturday and Sunday. The weekday pace estimate covers Monday through Friday.

For an existing installation with skills enabled, apply the plan_iso_days constraint and plan_step_free definition from daily_plan_v2.sql and the plan_build_steps definition from setup_skills.sql together. Leave all other versions of installed functions and all saved daily steps in place. Both the web and mobile clients use the same daily plan.
