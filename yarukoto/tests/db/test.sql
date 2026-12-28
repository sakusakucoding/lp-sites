-- やることカレンダーの DB テスト（ローカルの使い捨て Postgres で流す: npm run test:db）
\set ON_ERROR_STOP 1

-- 失敗するはずの SQL が失敗するか
create function public.t_fails(q text) returns boolean language plpgsql as $$
begin
  execute q;
  return false;
exception when others then
  return true;
end;
$$;
create function public.t_assert(ok boolean, msg text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'ASSERT FAILED: %', msg; end if;
end;
$$;

-- 利用者: 親A(papa)・親B(mama)・子(kid)・ほかの家族の親(other)・一覧にない人(stranger)・メール未確認(unconfirmed)
insert into auth.users values
  ('00000000-0000-0000-0000-00000000000a', 'Papa@example.com', now()),
  ('00000000-0000-0000-0000-00000000000b', 'mama@example.com', now()),
  ('00000000-0000-0000-0000-00000000000c', 'kid@example.com', now()),
  ('00000000-0000-0000-0000-00000000000d', 'other@example.com', now()),
  ('00000000-0000-0000-0000-00000000000e', 'stranger@example.com', now()),
  ('00000000-0000-0000-0000-00000000000f', 'unconfirmed@example.com', null);

select ykc_private.create_family('さくま家', 'papa@example.com', 'おとうさん') as fam \gset
select ykc_private.create_family('よその家', 'other@example.com', 'よそ') as fam2 \gset
insert into public.ykc_members values ('unconfirmed@example.com', :'fam', 'parent', '未確認', now());

-- 初期データ
select t_assert((select count(*) from ykc_tasks where family_id = :'fam') = 10, '初期のやることは10件');
select t_assert((select points from ykc_tasks where family_id = :'fam' and name = '食器洗い') = 15, '食器洗いは15pt');
select t_assert((select points from ykc_tasks where family_id = :'fam' and name = '金魚の餌やり') = 1, '金魚の餌やりは1pt');
select t_assert((select count(*) from ykc_rewards where family_id = :'fam') = 4, '交換メニューは4件');
select t_assert((select cost from ykc_rewards where family_id = :'fam' and name like '翌月のおこづかい%') = 1000, 'おこづかいは1000pt');

select id as t_dish from ykc_tasks where family_id = :'fam' and name = '食器洗い' \gset
select id as t_fish from ykc_tasks where family_id = :'fam' and name = '金魚の餌やり' \gset
select id as t_drill from ykc_tasks where family_id = :'fam' and name = 'ドリル' \gset
select id as t_drum from ykc_tasks where family_id = :'fam' and name = 'ドラム' \gset
select id as t_other from ykc_tasks where family_id = :'fam2' limit 1 \gset
select id as rw_dinner from ykc_rewards where family_id = :'fam' and cost = 50 and note is null \gset
select id as rw_money from ykc_rewards where family_id = :'fam' and cost = 1000 \gset
select ykc_private.today() as today \gset
select (ykc_private.today() - 1) as yday \gset
select (ykc_private.today() + 1) as tmrw \gset

-- 日付は日本時間
select t_assert(ykc_private.today() = (now() at time zone 'Asia/Tokyo')::date, '今日は日本時間');

-- ===== 親が家族に娘さんと親Bを入れる（親のアカウント）
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select ykc_upsert_member('Kid@Example.com ', 'child', 'むすめ');
select ykc_upsert_member('mama@example.com', 'parent', 'おかあさん');
select t_assert(t_fails($q$ select ykc_upsert_member('other@example.com', 'child', 'x') $q$), 'よその家族のアドレスは入れられない');
select t_assert(t_fails($q$ select ykc_upsert_member('papa@example.com', 'child', 'x') $q$), '自分を子どもにはできない');
select t_assert((select count(*) from ykc_members) = 4, '親Aは家族4人（未確認を含む）だけ見える');
select t_assert((ykc_me() ->> 'role') = 'parent', 'ykc_me: 親');
select t_assert(not (ykc_me() ->> 'has_pin')::boolean, 'PIN はまだない');
select ykc_set_pin('2580');
select t_assert(t_fails($q$ select ykc_set_pin('12a4') $q$), 'PIN は数字4桁');
select t_assert(t_fails($q$ select * from ykc_families $q$), '家族テーブル（PIN）は直接読めない');
select t_assert(t_fails($q$ insert into ykc_tasks(family_id,name,category,weekdays) values ('$q$ || :'fam' || $q$','x','help','{1}') $q$), 'テーブルへ直接書けない');
reset role;

select t_assert(ykc_can_sign_up('KID@example.com'), '一覧にある人は登録できる');
select t_assert(not ykc_can_sign_up('stranger@example.com'), '一覧にない人は登録できない');

-- ===== 一覧にない人・メール未確認の人は何も見えない
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', false);
select t_assert((select count(*) from ykc_tasks) = 0, '一覧にない人はやることが見えない');
select t_assert(ykc_me() is null, '一覧にない人は ykc_me が null');
select t_assert(t_fails($q$ select ykc_check('$q$ || :'t_dish' || $q$', ykc_private.today()) $q$), '一覧にない人はチェックできない');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
select t_assert((select count(*) from ykc_tasks) = 0, 'メール未確認の人は見えない');
reset role;

-- ===== 娘さん
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select t_assert((ykc_me() ->> 'role') = 'child', 'ykc_me: 子ども');
select t_assert((select count(*) from ykc_tasks) = 10, '娘さんは自分の家族のやることだけ見える');
select t_assert(t_fails($q$ select ykc_check('$q$ || :'t_other' || $q$', ykc_private.today()) $q$), 'よその家族のやることはチェックできない');
select t_assert(t_fails($q$ select ykc_check('$q$ || :'t_dish' || $q$', ykc_private.today() - 1) $q$), '娘さんは昨日の分をチェックできない');
select t_assert(t_fails($q$ select ykc_check('$q$ || :'t_dish' || $q$', ykc_private.today() + 1) $q$), '明日の分はチェックできない');
select t_assert(t_fails($q$ select ykc_approve('$q$ || :'t_dish' || $q$', ykc_private.today()) $q$), '娘さんは承認できない');
select t_assert(t_fails($q$ select ykc_set_pin('0000') $q$), '娘さんは PIN を変えられない');

-- 申請だけでは花丸にならない（承認で付く）
select t_assert(not ykc_check(:'t_dish', :'today'), '1つ目ではまだ');
select t_assert(not ykc_check(:'t_fish', :'today'), '同じ種類の2つ目ではまだ');
select t_assert(not ykc_check(:'t_drill', :'today'), '2種類ではまだ');
select t_assert((select status from ykc_checks where task_id = :'t_dish' and date = :'today') = 'applied', '娘さんのチェックは申請済み');
select t_assert((ykc_points() ->> 'earned')::int = 0, '承認前はポイント0');
select t_assert((ykc_points() ->> 'pending')::int = 26, '申請中は 15+1+10');
select t_assert(not ykc_check(:'t_drum', :'today'), '3種類そろっても申請だけでは花丸にならない');
select t_assert(not exists (select 1 from ykc_day_results where date = :'today'), '花丸はまだない');

-- ほかにやったことを足す（0pt・申請済み）
select ykc_add_day_task(:'today', '玄関そうじ', 'help') ->> 'id' as t_kid \gset
select t_assert((select status from ykc_checks where task_id = :'t_kid') = 'applied', '足した項目は申請済み');
select t_assert((select added_role from ykc_tasks where id = :'t_kid') = 'child', '足した人は子ども');
select t_assert(t_fails($q$ select ykc_add_day_task(ykc_private.today() + 1, 'x', 'help') $q$), '娘さんは明日に足せない');

-- 連絡帳
select ykc_post_comment(:'today', 'きょうは ドラムが たのしかった') as c_kid \gset
reset role;

-- ===== PIN で親画面へ（娘さんのスマホ）
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select t_assert((ykc_unlock_parent('1111') ->> 'reason') = 'wrong', 'ちがう PIN');
select t_assert(t_fails($q$ select ykc_approve_all() $q$), 'ちがう PIN では親になれない');
select t_assert((ykc_unlock_parent('2580') ->> 'ok')::boolean, '正しい PIN');
select t_assert((ykc_me() ->> 'parent_unlocked_until') is not null, '切り替え中');
select t_assert(t_fails($q$ select ykc_set_pin('0000') $q$), 'PIN 切り替え中でも PIN の再設定はできない（親のメールログインだけ）');
select t_assert(t_fails($q$ select ykc_upsert_member('x@example.com','child','x') $q$), 'PIN 切り替え中はメンバーを変えられない');
-- 子どもが足した項目にポイントを付けて承認
select t_assert(ykc_approve_all(:'today') = 4, 'まとめて承認は親のやることの4件だけ（子どもが足した項目は含めない）');
select t_assert((select status from ykc_checks where task_id = :'t_kid') = 'applied', '子どもが足した項目は申請中のまま');
select t_assert(exists (select 1 from ykc_day_results where date = :'today'), '3種類が承認されて花丸');
select t_assert(not ykc_approve(:'t_kid', :'today', 5), 'すでに花丸なので新しく確定はしない');
select t_assert((ykc_points() ->> 'earned')::int = 41, '15+1+10+10+5');
select t_assert((ykc_points() ->> 'pending')::int = 0, '申請中はなし');
-- 承認を取り消しても花丸はそのまま
select ykc_unapprove(:'t_drum', :'today');
select t_assert(exists (select 1 from ykc_day_results where date = :'today'), '承認を取り消しても花丸は消えない');
select ykc_approve(:'t_drum', :'today');
-- 親として連絡帳に書く
select ykc_post_comment(:'today', 'アトリエがあるので、学ぼうは免除です') as c_parent \gset
select t_assert((select author_role from ykc_daily_comments where id = :'c_parent') = 'parent', 'PIN 切り替え中は親として書く');
select t_assert((select author_name from ykc_daily_comments where id = :'c_parent') = 'おうちのひと', '名前はおうちのひと');
-- 昨日の分を親が直す（そのまま承認済み）
select t_assert(not ykc_check(:'t_dish', :'yday'), '昨日の食器洗い');
select t_assert((select status from ykc_checks where task_id = :'t_dish' and date = :'yday') = 'approved', '親のチェックは承認済み');
-- 昨日は免除の日として手で花丸
select ykc_mark_achieved(:'yday');
select t_assert((select manual from ykc_day_results where date = :'yday'), '手で付けた花丸');
select t_assert(t_fails($q$ select ykc_mark_achieved(ykc_private.today() + 1) $q$), '明日に花丸は付けられない');
-- 条件で付いた花丸は親でも消せない
select ykc_unmark_achieved(:'today');
select t_assert(exists (select 1 from ykc_day_results where date = :'today'), '条件で付いた花丸は消えない');
select ykc_lock_parent();
select t_assert(t_fails($q$ select ykc_approve_all() $q$), 'こどもにもどしたら親の操作はできない');
reset role;

-- PIN のロック（5回まちがえると15分）
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select ykc_unlock_parent('0000'), ykc_unlock_parent('0000'), ykc_unlock_parent('0000'), ykc_unlock_parent('0000');
select t_assert((ykc_unlock_parent('0000') ->> 'reason') = 'locked', '5回目でロック');
select t_assert((ykc_unlock_parent('2580') ->> 'reason') = 'locked', 'ロック中は正しい PIN でも入れない');
reset role;
-- 親がメールでログインして PIN を再設定するとロックも解ける
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select ykc_set_pin('1357');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select t_assert((ykc_unlock_parent('2580') ->> 'reason') = 'wrong', '古い PIN はもう使えない');
select t_assert((ykc_unlock_parent('1357') ->> 'ok')::boolean, '新しい PIN で入れる');
select ykc_lock_parent();
reset role;

-- ===== 交換（承認済み 41 + 昨日の食器洗い 15 = 56pt）
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select t_assert((ykc_points() ->> 'earned')::int = 56, '承認済みは56pt');
select t_assert(t_fails($q$ select ykc_request_reward('$q$ || :'rw_money' || $q$') $q$), 'ポイントが足りない特典は申請できない');
select ykc_request_reward(:'rw_dinner') as req1 \gset
select t_assert((ykc_points() ->> 'available')::int = 6, '申請中の50ptは使えない');
select t_assert((ykc_points() ->> 'balance')::int = 56, '承認前は残高は減らない');
select t_assert(t_fails($q$ select ykc_request_reward('$q$ || :'rw_dinner' || $q$') $q$), '申請中の分を差し引くと足りない');
select t_assert(t_fails($q$ select ykc_decide_request('$q$ || :'req1' || $q$', true) $q$), '娘さんは自分で承認できない');
select t_assert(t_fails($q$ select ykc_upsert_reward(null, 'x', 1) $q$), '娘さんはメニューを変えられない');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select ykc_decide_request(:'req1', true);
select t_assert((ykc_points() ->> 'balance')::int = 6, '承認で50pt減る');
select t_assert((ykc_points() ->> 'spent')::int = 50, '使ったのは50pt');
select ykc_upsert_reward(null, 'シール1まい', 5, 'ためし') as rw_seal \gset
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select ykc_request_reward(:'rw_seal') as req2 \gset
select ykc_cancel_request(:'req2');
select t_assert((select status from ykc_redemptions where id = :'req2') = 'cancelled', '取り下げ');
select ykc_request_reward(:'rw_seal') as req3 \gset
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select ykc_decide_request(:'req3', false);
select t_assert((select status from ykc_redemptions where id = :'req3') = 'rejected', '見送り');
select t_assert((ykc_points() ->> 'available')::int = 6, '見送りではポイントは減らない');
select t_assert(t_fails($q$ select ykc_decide_request('$q$ || :'req3' || $q$', true) $q$), '決めた申請はもう変えられない');
-- 承認済みを外すと確定ポイントも減る（親の修正）
select ykc_unapprove(:'t_dish', :'yday');
select t_assert((ykc_points() ->> 'pending')::int = 15, '承認を取り消すと申請中にもどる');
select ykc_approve(:'t_dish', :'yday');
-- やることのマスタを変えても過去のポイントは変わらない
select ykc_upsert_task(:'t_dish', '食器洗い', 'help', 99, '{1,3}');
select t_assert((ykc_points() ->> 'earned')::int = 56, 'マスタを変えても確定ポイントは同じ');
select t_assert(exists (select 1 from ykc_day_results where date = ykc_private.today()), 'マスタを変えても花丸はそのまま');
select ykc_archive_task(:'t_fish');
reset role;
select t_assert(not exists (select 1 from ykc_private.scheduled(:'fam', ykc_private.today()) s where s.id = :'t_fish'), '消したやることは予定に出ない');

-- 娘さんのコメントは娘さんが消せる。親のコメントは消せない
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select ykc_delete_comment(:'c_parent');
select t_assert(exists (select 1 from ykc_daily_comments where id = :'c_parent'), '娘さんは親のコメントを消せない');
select ykc_delete_comment(:'c_kid');
select t_assert(not exists (select 1 from ykc_daily_comments where id = :'c_kid'), '娘さんは自分のコメントを消せる');
reset role;

-- よその家族からは見えない
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
select t_assert((select count(*) from ykc_checks) = 0, 'よその家族のチェックは見えない');
select t_assert((select count(*) from ykc_daily_comments) = 0, 'よその家族の連絡帳は見えない');
select t_assert((select count(*) from ykc_members) = 1, 'よその家族のメンバーは見えない');
reset role;

-- 通知（Web Push）: 家族のメンバーが登録でき、合言葉がないと宛先は読めない
insert into ykc_private.push_config values (1, encode(extensions.digest('s3cret', 'sha256'), 'hex'));
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select t_assert(t_fails($q$ select ykc_push_subscribe('http://push.example/kid', 'k', 'a') $q$), 'https 以外は登録できない（娘さんも）');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select ykc_push_subscribe('https://push.example/papa', 'k', 'a');
select ykc_push_subscribe('https://push.example/papa', 'k2', 'a2');
select t_assert(t_fails($q$ select ykc_push_subscribe('http://push.example/x', 'k', 'a') $q$), 'https 以外は登録できない');
select t_assert(t_fails($q$ select * from ykc_push_subs $q$), '端末の一覧は直接読めない');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
select ykc_push_subscribe('https://push.example/other', 'k', 'a');
reset role;
select t_assert((select count(*) from ykc_push_subs) = 2, '同じ端末は1件にまとまる');
select t_assert((select p256dh from ykc_push_subs where endpoint = 'https://push.example/papa') = 'k2', '登録し直すと鍵が新しくなる');
-- 承認待ちを1件つくる
insert into ykc_redemptions (family_id, reward_name, cost, requested_by)
  values (:'fam', 'テスト', 10, '00000000-0000-0000-0000-00000000000c');
set role anon;
select t_assert(t_fails($q$ select ykc_push_digest('wrong') $q$), '合言葉がちがうと読めない');
select t_assert(t_fails($q$ select ykc_push_digest(null) $q$), '合言葉なしでは読めない');
select t_assert(jsonb_array_length(ykc_push_digest('s3cret')) = 1, '承認待ちのある家族の親だけに送る');
select t_assert((ykc_push_digest('s3cret') -> 0 ->> 'endpoint') = 'https://push.example/papa', '宛先は親の端末');
select t_assert((ykc_push_digest('s3cret') -> 0 ->> 'requests')::int >= 1, '交換の申請を数える');
select t_assert(t_fails($q$ select ykc_push_drop('wrong', 'https://push.example/papa') $q$), '合言葉がちがうと消せない');
select ykc_push_drop('s3cret', 'https://push.example/other');
reset role;
select t_assert(not exists (select 1 from ykc_push_subs where endpoint = 'https://push.example/other'), '届かない端末は消せる');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select ykc_push_unsubscribe('https://push.example/papa');
reset role;
select t_assert(not exists (select 1 from ykc_push_subs), '自分の端末の通知はやめられる');

-- チャットの新着通知: 書いた人以外の家族の端末だけ。ほかの家族には届かない
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select ykc_push_subscribe('https://push.example/kid', 'k', 'a');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select ykc_push_subscribe('https://push.example/papa', 'k', 'a');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
select ykc_push_subscribe('https://push.example/other', 'k', 'a');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select ykc_post_comment(:'today', 'ただいま') as c_papa \gset
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select ykc_post_comment(:'today', 'おかえり') as c_kid2 \gset
reset role;
select t_assert(t_fails(format($q$ select ykc_push_comment('wrong', %L) $q$, :'c_kid2')), '合言葉がちがうとチャットの宛先は読めない');
select t_assert(jsonb_array_length(ykc_push_comment('s3cret', :'c_kid2') -> 'targets') = 1, '宛先は書いた人以外の家族の端末だけ');
select t_assert((ykc_push_comment('s3cret', :'c_kid2') -> 'targets' -> 0 ->> 'endpoint') = 'https://push.example/papa', '娘さんの書き込みは親へ');
select t_assert((ykc_push_comment('s3cret', :'c_papa') -> 'targets' -> 0 ->> 'endpoint') = 'https://push.example/kid', '親の書き込みは娘さんへ');
select t_assert(jsonb_array_length(ykc_push_comment('s3cret', :'c_papa') -> 'targets') = 1, '親の書き込みは自分の端末へは送らない');
select t_assert((ykc_push_comment('s3cret', gen_random_uuid())) is null, '存在しない書き込みは宛先なし');
delete from ykc_push_subs;

-- 花丸ボーナスゲーム: 花丸の日に1回だけ。子どものアカウントだけ。ポイントは経過時間で頭打ち
select (ykc_points() ->> 'earned')::int as earned0 \gset
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select t_assert(t_fails($q$ select ykc_bonus_start(ykc_private.today()) $q$), '親はボーナスゲームを始められない');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select t_assert(t_fails($q$ select ykc_bonus_start(ykc_private.today() - 3) $q$), '花丸のない日はボーナスがない');
select ykc_bonus_start(ykc_private.today());
select t_assert(t_fails($q$ select ykc_bonus_start(ykc_private.today()) $q$), '同じ日は2回遊べない');
select t_assert(ykc_bonus_finish(ykc_private.today(), 10) = 1, '始めてすぐ送った10ptは1ptまで');
select t_assert(t_fails($q$ select ykc_bonus_finish(ykc_private.today(), 10) $q$), '結果は1回しか送れない');
reset role;
select t_assert((ykc_private.points(:'fam') ->> 'earned')::int = :earned0 + 1, 'ボーナスは確定ポイントに入る');
select t_assert((ykc_private.points(:'fam') ->> 'bonus')::int = 1, 'ボーナスの合計も見える');
-- 昨日の花丸ぶん：30秒たったことにして10pt
insert into ykc_day_results (family_id, kid_id, date) values (:'fam', (select id from ykc_kids where family_id = :'fam'), ykc_private.today() - 1) on conflict do nothing;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select ykc_bonus_start(ykc_private.today() - 1);
reset role;
update ykc_bonus_plays set started_at = now() - interval '31 seconds' where date = ykc_private.today() - 1;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select t_assert(ykc_bonus_finish(ykc_private.today() - 1, 99) = 10, '30秒たてば最大の10ptまで');
select t_assert((select count(*) from ykc_bonus_plays) = 2, '自分の家族のボーナスは読める');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
select t_assert((select count(*) from ykc_bonus_plays) = 0, 'よその家族のボーナスは見えない');
select t_assert(t_fails($q$ insert into ykc_bonus_plays(family_id, kid_id, date, points) values (gen_random_uuid(), gen_random_uuid(), ykc_private.today(), 10) $q$), '直接は書き込めない');
reset role;

-- ===== 弟（ポイントなしの子ども）: 家のお手伝い2つ＋やってみよう1つ。両方そろって承認されると花丸、貯金箱に10円
select t_assert((select count(*) from ykc_kids where family_id = :'fam') = 1, '子どもは最初1人');
select ykc_private.add_kid(:'fam', 'おとうと', 'simple') as k2 \gset
select ykc_private.add_kid(:'fam2', 'よその弟', 'simple') as k_other \gset
select (select id from ykc_kids where family_id = :'fam' and kind = 'points') as k1 \gset
select t_assert((select count(*) from ykc_tasks where kid_id = :'k2') = 3, '弟の最初のやることは3つ');
select t_assert((select count(*) from ykc_tasks where kid_id = :'k2' and category = 'help') = 2, '家のお手伝いは2つ');
select t_assert((select count(*) from ykc_tasks where kid_id = :'k2' and points <> 0) = 0, '弟のやることにポイントはない');
select id as b_prep from ykc_tasks where kid_id = :'k2' and name = '保育園の準備片付け' \gset
select id as b_tidy from ykc_tasks where kid_id = :'k2' and name = '遊んだもののお片付け' \gset
select id as b_write from ykc_tasks where kid_id = :'k2' and category = 'try' \gset

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select t_assert((select count(*) from ykc_kids) = 2, '娘さんは家族の子ども2人が見える');
select t_assert(not (ykc_piggy() ? :'k_other'), 'よその貯金箱は見えない');
select ykc_check(:'b_prep', :'today');
select ykc_check(:'b_tidy', :'today');
select ykc_check(:'b_write', :'today');
select t_assert((select count(*) from ykc_checks where kid_id = :'k2' and status = 'applied') = 3, '娘さんが弟の分もチェックできる（申請済み）');
select t_assert(t_fails(format($q$ select ykc_add_day_task(ykc_private.today(), 'x', 'help', null, %L) $q$, :'k2')), '弟には子どもが自由に足せない');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select ykc_approve(:'b_prep', :'today');
select ykc_approve(:'b_tidy', :'today');
reset role;
select t_assert(not exists (select 1 from ykc_day_results where kid_id = :'k2'), 'やってみようが承認されるまで花丸はない');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select t_assert(ykc_approve(:'b_write', :'today'), '両方そろって承認されると花丸');
select t_assert((ykc_piggy() ->> :'k2')::int = 10, '貯金箱に10円');
select t_assert((ykc_piggy() ->> :'k1')::int = 0, '姉の貯金箱は0円（ポイント制）');
reset role;
select t_assert((select count(*) from ykc_day_results where kid_id = :'k1' and date = :'today') = 1, '姉の花丸は姉のもの');
select t_assert((select count(*) from ykc_day_results where kid_id = :'k2') = 1, '弟の花丸は1つ');

-- 弟の設定: ポイントはいつも0、学ぼうはない、親だけが足せる
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select ykc_upsert_task(null, 'ブロック', 'help', 50, '{1}', null, :'k2') as b_new \gset
select t_assert((select points from ykc_tasks where id = :'b_new') = 0, '弟のやることのポイントは0にそろえる');
select t_assert(t_fails(format($q$ select ykc_upsert_task(null, 'x', 'learn', 0, '{1}', null, %L) $q$, :'k2')), '弟に学ぼうは作れない');
select ykc_add_day_task(ykc_private.today() + 1, 'おでかけ', 'try', 99, :'k2');
select t_assert((select points from ykc_tasks where name = 'おでかけ') = 0, '親が足した弟の項目もポイントは0');
select t_assert(t_fails(format($q$ select ykc_upsert_task(null, 'x', 'help', 0, '{1}', null, %L) $q$, :'k_other')), 'よその子どもには足せない');
select ykc_rename_kid(:'k2', 'たろう');
select t_assert((select name from ykc_kids where id = :'k2') = 'たろう', '名前を変えられる');
select ykc_add_kid('じろう', 'simple') as k3 \gset
select t_assert((select count(*) from ykc_tasks where kid_id = :'k3') = 3, '親が子どもを足せる');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select t_assert(t_fails(format($q$ select ykc_rename_kid(%L, 'x') $q$, :'k1')), '娘さんは名前を変えられない');
select t_assert(t_fails($q$ select ykc_add_kid('x', 'simple') $q$), '娘さんは子どもを足せない');

-- 弟のボーナスゲーム: 花丸の日に1回。ポイントは付かない
select ykc_bonus_start(ykc_private.today(), :'k2');
select t_assert(t_fails(format($q$ select ykc_bonus_start(ykc_private.today(), %L) $q$, :'k2')), '弟も同じ日は2回遊べない');
select t_assert(ykc_bonus_finish(ykc_private.today(), 10, :'k2') = 0, '弟のゲームはポイントなし');
select t_assert(t_fails(format($q$ select ykc_bonus_start(ykc_private.today(), %L) $q$, :'k3')), '花丸のない子どもはボーナスがない');
select t_assert(t_fails(format($q$ select ykc_bonus_start(ykc_private.today(), %L) $q$, :'k_other')), 'よその子どもでは遊べない');
reset role;
select t_assert((ykc_private.points(:'fam') ->> 'earned')::int = :earned0 + 1 + 10, '弟のゲームで姉のポイントは増えない');

-- ===== 貯金箱の払い戻し申請（10円単位。承認で残高が減る。申請中の分は使えない）
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select t_assert((ykc_piggy_summary() -> :'k2' ->> 'earned')::int = 10, '累積は10円');
select t_assert((ykc_piggy_summary() -> :'k2' ->> 'balance')::int = 10, '残高は10円');
select t_assert(t_fails(format($q$ select ykc_piggy_request(%L, 5) $q$, :'k2')), '10円単位でないと申請できない');
select t_assert(t_fails(format($q$ select ykc_piggy_request(%L, 20) $q$, :'k2')), '残高を超える申請はできない');
select t_assert(t_fails(format($q$ select ykc_piggy_request(%L, 10) $q$, :'k1')), 'ポイント制の子どもに貯金箱はない');
select t_assert(t_fails(format($q$ select ykc_piggy_request(%L, 10) $q$, :'k_other')), 'よその子どもの貯金箱は使えない');
select ykc_piggy_request(:'k2', 10) as w1 \gset
select t_assert((ykc_piggy_summary() -> :'k2' ->> 'available')::int = 0, '申請中の分は申請に使えない');
select t_assert((ykc_piggy_summary() -> :'k2' ->> 'balance')::int = 10, '申請中はまだ残高が減らない');
select t_assert(t_fails(format($q$ select ykc_piggy_request(%L, 10) $q$, :'k2')), '申請中の分を重ねて申請できない');
select t_assert(t_fails(format($q$ select ykc_piggy_decide(%L, true) $q$, :'w1')), '娘さんは承認できない');
select ykc_piggy_cancel(:'w1');
select t_assert((ykc_piggy_summary() -> :'k2' ->> 'available')::int = 10, '取り下げると申請に使える額がもどる');
select ykc_piggy_request(:'k2', 10) as w2 \gset
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select ykc_piggy_decide(:'w2', true);
select t_assert((ykc_piggy_summary() -> :'k2' ->> 'balance')::int = 0, '承認すると残高が減る');
select t_assert((ykc_piggy_summary() -> :'k2' ->> 'earned')::int = 10, '累積は減らない（記録として残る）');
select t_assert((ykc_piggy_summary() -> :'k2' ->> 'spent')::int = 10, '払い出した合計');
select t_assert(t_fails(format($q$ select ykc_piggy_decide(%L, true) $q$, :'w2')), '決めた申請は決め直せない');
select t_assert((select count(*) from ykc_piggy_withdrawals) = 2, '申請の記録は家族で読める');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
select t_assert((select count(*) from ykc_piggy_withdrawals) = 0, 'よその家族の申請は見えない');
select t_assert(t_fails($q$ insert into ykc_piggy_withdrawals(family_id, kid_id, amount, requested_by) values (gen_random_uuid(), gen_random_uuid(), 10, gen_random_uuid()) $q$), '直接は書き込めない');
reset role;

-- ===== 有給：休む日を選んで申請。承認された日は花丸が付かない
reset role;
select id as rw_off from ykc_rewards where family_id = :'fam' and day_off \gset
select id as off_kid from ykc_kids where family_id = :'fam' and kind = 'points' order by sort limit 1 \gset
select t_assert((select name from ykc_rewards where id = :'rw_off') = '有給申請権', '有給は休む日を選ぶメニュー');
-- 残高を足す（昔の日のチェック）
insert into ykc_checks(task_id, date, family_id, kid_id, category, points, status, checked_by)
  values (:'t_dish', ykc_private.today() - 60, :'fam', :'off_kid', 'help', 500, 'approved', gen_random_uuid());
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select t_assert(t_fails(format($q$ select ykc_request_reward(%L) $q$, :'rw_off')), '休む日がないと申請できない');
select t_assert(t_fails(format($q$ select ykc_request_reward(%L, ykc_private.today() - 8) $q$, :'rw_off')), '8日前の日は申請できない');
select ykc_request_reward(:'rw_off', ykc_private.today() - 7) as off0 \gset
select t_assert((select day_off_date from ykc_redemptions where id = :'off0') = ykc_private.today() - 7, '7日前までは事後でも申請できる');
select ykc_cancel_request(:'off0');
select t_assert(t_fails(format($q$ select ykc_request_reward(%L, ykc_private.today()) $q$, :'rw_off')), 'もう花丸の日は申請できない');
select t_assert(t_fails(format($q$ select ykc_request_reward(%L, ykc_private.today() + 3, %L) $q$, :'rw_off', :'k2')), 'ポイントなしの子どもは申請できない');
select ykc_request_reward(:'rw_off', :'tmrw') as off1 \gset
select t_assert((select day_off_date from ykc_redemptions where id = :'off1') = :'tmrw', '休む日が残る');
select t_assert(t_fails(format($q$ select ykc_request_reward(%L, %L) $q$, :'rw_off', :'tmrw')), '同じ日は二重に申請できない');
select ykc_cancel_request(:'off1');
select ykc_request_reward(:'rw_off', :'tmrw') as off2 \gset
reset role;
-- 申請中はまだ休みではない。承認で休みになり、3種類が承認済みでも花丸は付かない
select t_assert(not ykc_private.is_day_off(:'off_kid', :'tmrw'), '申請中は休みではない');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select ykc_decide_request(:'off2', true);
reset role;
select t_assert(ykc_private.is_day_off(:'off_kid', :'tmrw'), '承認で休みになる');
insert into ykc_checks(task_id, date, family_id, kid_id, category, points, status, checked_by)
  select t, :'tmrw', :'fam', :'off_kid', c, 1, 'approved', gen_random_uuid()
  from (values (:'t_dish'::uuid, 'help'), (:'t_drill'::uuid, 'learn'), (:'t_drum'::uuid, 'try')) v(t, c);
select t_assert(not ykc_private.settle_kid(:'off_kid', :'tmrw'), '有給の日は花丸が付かない');
select t_assert(not exists (select 1 from ykc_day_results where kid_id = :'off_kid' and date = :'tmrw'), '花丸の記録もない');
-- 申請中に花丸が付いた日は承認できない（見送りはできる）
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select ykc_request_reward(:'rw_off', ykc_private.today() + 2) as off3 \gset
reset role;
insert into ykc_day_results(family_id, kid_id, date) values (:'fam', :'off_kid', ykc_private.today() + 2);
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select t_assert(t_fails(format($q$ select ykc_decide_request(%L, true) $q$, :'off3')), '花丸の日の有給は承認できない');
select ykc_decide_request(:'off3', false);
-- メニューの修正は、指定しなければ有給の設定を変えない
select ykc_upsert_reward(:'rw_off', '有給', 60);
select t_assert((select day_off from ykc_rewards where id = :'rw_off'), '名前を変えても有給のまま');
reset role;

-- anon は何もできない
set role anon;
select t_assert(t_fails($q$ select * from ykc_tasks $q$) or (select count(*) from ykc_tasks) = 0, 'anon は読めない');
select t_assert(t_fails($q$ select ykc_me() $q$), 'anon は ykc_me を呼べない');
reset role;

\echo OK
