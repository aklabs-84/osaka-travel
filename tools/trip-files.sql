-- 같이 보기 첨부(숙소 예약 화면·e티켓) 서랍. 여행 코드를 아는 사람만 넣고/보고/지울 수 있다. 여권 칸(pass)은 받지 않는다.
create table if not exists public.trip_files(
 trip text not null,
 id text not null,
 sec text not null check (sec in ('hotel','fout','fback')),
 n text not null default '',
 pdf boolean not null default false,
 data text not null,
 size int not null,
 ts timestamptz not null default clock_timestamp(),
 primary key (trip, id)
);
alter table public.trip_files enable row level security;
revoke all on public.trip_files from anon, authenticated;

create or replace function public.file_put(p_trip text, p_id text, p_sec text, p_n text, p_pdf boolean, p_data text)
returns void language plpgsql security definer set search_path = '' as $$
begin
 if p_trip is null or length(p_trip) < 16 or length(p_trip) > 64 then raise exception 'bad trip'; end if;
 if p_sec not in ('hotel','fout','fback') then raise exception 'bad sec'; end if;
 if length(coalesce(p_id,'')) not between 1 and 40 then raise exception 'bad id'; end if;
 if p_data is null or length(p_data) > 7000000 then raise exception 'too big'; end if;
 if (select count(*) from public.trip_files where trip = p_trip and id <> p_id) >= 30 then raise exception 'too many'; end if;
 if (select coalesce(sum(size),0) from public.trip_files where trip = p_trip and id <> p_id) + length(p_data) > 80000000 then raise exception 'full'; end if;
 insert into public.trip_files (trip, id, sec, n, pdf, data, size)
 values (p_trip, p_id, p_sec, left(coalesce(p_n,''),40), coalesce(p_pdf,false), p_data, length(p_data))
 on conflict (trip, id) do update set sec = excluded.sec, n = excluded.n, pdf = excluded.pdf, data = excluded.data, size = excluded.size, ts = clock_timestamp();
end $$;

-- 목록은 가볍게(내용 없이)
create or replace function public.file_list(p_trip text)
returns table (id text, sec text, n text, pdf boolean, size int)
language sql stable security definer set search_path = '' as $$
 select f.id, f.sec, f.n, f.pdf, f.size from public.trip_files f
 where length(p_trip) >= 16 and f.trip = p_trip order by f.ts limit 30
$$;

create or replace function public.file_get(p_trip text, p_id text)
returns text language sql stable security definer set search_path = '' as $$
 select f.data from public.trip_files f where length(p_trip) >= 16 and f.trip = p_trip and f.id = p_id
$$;

create or replace function public.file_del(p_trip text, p_id text)
returns void language sql security definer set search_path = '' as $$
 delete from public.trip_files f where length(p_trip) >= 16 and f.trip = p_trip and f.id = p_id
$$;

revoke all on function public.file_put(text,text,text,text,boolean,text) from public;
revoke all on function public.file_list(text) from public;
revoke all on function public.file_get(text,text) from public;
revoke all on function public.file_del(text,text) from public;
grant execute on function public.file_put(text,text,text,text,boolean,text) to anon, authenticated;
grant execute on function public.file_list(text) to anon, authenticated;
grant execute on function public.file_get(text,text) to anon, authenticated;
grant execute on function public.file_del(text,text) to anon, authenticated;
