create view public.shelter_animal_list with (security_invoker = true) as
select id, desertion_no, notice_no, care_reg_no, process_state,
       notice_start_date, notice_end_date, happened_date, source_updated_at,
       kind_cd, kind_nm, kind_full_nm, up_kind_nm,
       case
         when up_kind_cd in ('417000', '422400', '429900') then up_kind_cd
         when up_kind_nm ~* '(개|강아지|dog|417000)' then '417000'
         when up_kind_nm ~* '(고양이|묘|cat|422400)' then '422400'
         when up_kind_nm ~* '(기타|other|429900)' then '429900'
       end as up_kind_cd,
       sex_cd, neuter_yn, age, birth_year, color_cd, care_nm, org_nm,
       care_addr, rfid_cd, happen_place, special_mark,
       regexp_replace(special_mark, '[[:space:]]+', '', 'g') as compact_mark,
       (select url from unnest(popfiles) with ordinality as photo(url, pos)
        where btrim(url) <> '' order by pos limit 1) as photo_url,
       case when notice_end_date >= (now() at time zone 'Asia/Seoul')::date
            then notice_end_date end as upcoming_deadline
from public.animals;

revoke all on public.shelter_animal_list from public, anon, authenticated;
grant select on public.shelter_animal_list to service_role;
