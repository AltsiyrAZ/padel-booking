-- ============================================================================
-- Demo data. Run AFTER 0001_schema.sql.
-- ============================================================================

insert into venues (name, address, city, phone, email, open_time, close_time, slot_minutes)
values ('Padel Pro Arena', '12 Racquet Lane', 'London',
        '+442071234567', 'hello@padelproarena.test',
        '08:00', '23:00', 90);

insert into courts (venue_id, name, surface_type, is_indoor, price_per_hour)
select id, c.name, c.surface, c.indoor, c.price
from venues,
     (values
       ('Court 1 — Centre', 'Artificial grass', true,  32.00),
       ('Court 2 — Panoramic', 'Artificial grass', true,  30.00),
       ('Court 3 — Outdoor', 'Artificial grass', false, 24.00),
       ('Court 4 — Outdoor', 'Concrete',        false, 22.00)
     ) as c(name, surface, indoor, price)
where venues.name = 'Padel Pro Arena';


-- ----------------------------------------------------------------------------
-- Make yourself staff so you can see /admin.
--
-- Sign up through the website FIRST, then run this with your own email.
-- ----------------------------------------------------------------------------
-- insert into venue_staff (venue_id, user_id, role)
-- select v.id, u.id, 'owner'
-- from venues v, auth.users u
-- where v.name = 'Padel Pro Arena'
--   and u.email = 'you@example.com'
-- on conflict do nothing;
