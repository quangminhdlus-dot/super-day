-- Dọn nhật ký lịch chạy tự động (ngăn cron, đang khoảng 6,6 MB vì cron chạy 5 phút một lần).
-- Giữ 7 ngày gần nhất; mỗi ngày 03:17 UTC (10:17 giờ Việt Nam) xóa phần cũ hơn.
-- Không đổi lịch super-day-reminders.
delete from cron.job_run_details where end_time < now() - interval '7 days';
select cron.unschedule(jobid) from cron.job where jobname = 'super-day-cron-log-cleanup';
select cron.schedule('super-day-cron-log-cleanup', '17 3 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
