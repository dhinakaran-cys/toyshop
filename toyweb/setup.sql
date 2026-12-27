create table products(id bigint generated always as identity primary key, name text not null,
  category text not null default '', price numeric(10,2) not null check(price>0),
  stock int not null check(stock>=0), low_at int not null default 5, image_url text,
  active boolean not null default true);
create table orders(id bigint generated always as identity primary key, token uuid not null default gen_random_uuid(),
  source text, customer text, phone text, address text, payment text, upi_ref text default '',
  status text, total numeric(10,2) default 0, items jsonb default '[]', created_at timestamptz default now());
create table admins(user_id uuid primary key references auth.users on delete cascade);

create function is_admin() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from admins where user_id=auth.uid()) $$;

alter table products enable row level security;
alter table orders enable row level security;
alter table admins enable row level security;
create policy p_read on products for select using (active or is_admin());
create policy p_admin on products for all using (is_admin()) with check (is_admin());
create policy o_admin on orders for all using (is_admin()) with check (is_admin());

-- Prices and stock are handled here, so a customer cannot change them from the browser.
create function place_order(p_items jsonb, p_customer text, p_phone text, p_address text, p_payment text, p_counter boolean)
returns orders language plpgsql security definer set search_path=public as $$
declare o orders; p products; r record; lines jsonb := '[]'; sum_total numeric := 0;
  shop boolean := coalesce(p_counter,false) and is_admin();
begin
  if jsonb_array_length(p_items)=0 or jsonb_array_length(p_items)>50 then raise exception 'Your cart is empty or too large'; end if;
  if not shop and (coalesce(trim(p_customer),'')='' or coalesce(trim(p_address),'')=''
     or coalesce(p_phone,'') !~ '^[6-9][0-9]{9}$' or p_payment not in ('UPI','Cash on delivery'))
  then raise exception 'Enter your name, address and a 10-digit mobile number'; end if;
  for r in select (x->>'id')::bigint id, sum((x->>'qty')::int)::int qty from jsonb_array_elements(p_items) x group by 1 order by 1 loop
    if r.qty is null or r.qty<1 or (not shop and r.qty>10) then raise exception 'Quantity must be 1 to 10 per toy'; end if;
    update products set stock=stock-r.qty where id=r.id and active and stock>=r.qty returning * into p;
    if not found then raise exception 'Not enough stock for one of the toys'; end if;
    lines := lines || jsonb_build_object('id',p.id,'name',p.name,'price',p.price,'qty',r.qty);
    sum_total := sum_total + p.price*r.qty;
  end loop;
  insert into orders(source,customer,phone,address,payment,status,total,items)
  values(case when shop then 'Counter' else 'Online' end, left(p_customer,100), p_phone, left(p_address,300), p_payment,
    case when shop then 'Paid' when p_payment='UPI' then 'Awaiting payment' else 'Pending' end, sum_total, lines)
  returning * into o;
  return o;
end $$;

create function add_upi_ref(p_token uuid, p_ref text) returns void language sql security definer set search_path=public as
$$ update orders set upi_ref=p_ref where token=p_token and status='Awaiting payment' and p_ref ~ '^[0-9]{12}$' $$;

create function cancel_order(p_id bigint) returns void language plpgsql security definer set search_path=public as $$
declare l jsonb; x jsonb;
begin
  if not is_admin() then raise exception 'Staff only'; end if;
  update orders set status='Cancelled' where id=p_id and status<>'Cancelled' returning items into l;
  for x in select * from jsonb_array_elements(coalesce(l,'[]')) loop
    update products set stock=stock+(x->>'qty')::int where id=(x->>'id')::bigint;
  end loop;
end $$;

grant usage on schema public to anon, authenticated;
grant select on products to anon, authenticated;
grant insert, update on products to authenticated;
grant select, update on orders to authenticated;
grant execute on function is_admin, place_order, add_upi_ref, cancel_order to anon, authenticated;

insert into storage.buckets(id,name,public) values('toys','toys',true) on conflict do nothing;
create policy toys_upload on storage.objects for insert to authenticated with check (bucket_id='toys' and public.is_admin());
