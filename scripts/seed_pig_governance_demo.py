#!/usr/bin/env python3
"""Write transactional MySQL fixtures for 10 consecutive days to stdout.

Example: python3 scripts/seed_pig_governance_demo.py > /tmp/pig-demo.sql
Load that file into a local pig_governance database with the mysql client.
The script inserts a labelled batch, refuses to reinsert the same end date, and
returns row counts. Static sample attachments are served from public/seed-demo.
"""

import argparse
from datetime import date, datetime, time, timedelta
import json
from zoneinfo import ZoneInfo


class Ref(str):
    """A previously assigned MySQL session variable."""


class Seed:
    def __init__(self, end):
        self.end = end
        self.first = end - timedelta(days=9)
        self.code = end.strftime("%Y%m%d")
        self.marker = f"demo10_{self.code}"
        self.tables = {}
        self.farms = []
        self.suffix = 0

    @staticmethod
    def literal(value):
        if isinstance(value, Ref):
            return str(value)
        if value is None:
            return "NULL"
        if isinstance(value, (int, float)):
            return str(value)
        return "'" + str(value).replace("'", "''") + "'"

    def add(self, table, at, capture=None, **fields):
        fields.update(create_by=self.marker, create_time=at, del_flag=0)
        values = ", ".join(self.literal(value) for value in fields.values())
        columns = ", ".join(f"`{column}`" for column in fields)
        print(f"INSERT INTO `{table}` ({columns}) VALUES ({values});")
        self.tables[table] = self.tables.get(table, 0) + 1
        if capture:
            print(f"SET {capture}=LAST_INSERT_ID();")
        return capture

    def ref(self):
        self.suffix += 1
        return Ref(f"@demo_ref_{self.suffix}")

    def number(self, prefix, farm, day, seq=0):
        return f"D10-{self.code}-{prefix}-{farm}-{day:02d}-{seq}"

    def reference_data(self, now):
        created = datetime.combine(self.first, time(7))
        products = {}
        for kind, label in [(1, "双通道摄像头"), (3, "环境监测器"), (4, "液位计"), (6, "流量计")]:
            products[kind] = self.add(
                "biz_product", created, self.ref(), product_name=f"【测试】{label} {self.code}",
                product_type=kind, manufacturer="测试设备厂商", model=f"DEMO-{kind}", unit="台",
                product_image="/seed-demo/capture.jpg",
                tech_desc="界面联调用模拟设备，无真实硬件连接", status=1
            )
        for i, name in enumerate(("青溪养殖场", "松岭养殖场"), 1):
            farm = self.add(
                "biz_farm", created, self.ref(), farm_name=f"【测试】{name}",
                farm_code=f"D10-{self.code}-F{i}", org_id=Ref(f"@seed_org_{i}"),
                scale_type=i + 1, address="巫溪县测试示范区", leader=f"测试负责人{i}",
                build_date=self.first.isoformat(), breed_variety="育肥猪",
                device_require_num=6, dung_pool_area=22, sewage_pool_area=35,
                dung_pool_volume=80, sewage_pool_volume=120,
                longitude=Ref(f"@seed_lon_{i}"), latitude=Ref(f"@seed_lat_{i}"), status=1
            )
            pens = {}
            for key, label, kind, capacity in [
                ("A", "一号育肥舍", 1, 300), ("B", "二号保育舍", 2, 200),
                ("G", "一号赶猪台", 3, None), ("D", "化粪池", 5, None),
                ("W", "污水池", 4, None)
            ]:
                pens[key] = (self.add(
                    "biz_pen", created, self.ref(), farm_id=farm, pen_name=label,
                    pen_code=f"D10-{self.code}-{i}-{key}", pen_type=kind, capacity=capacity,
                    sort=len(pens) + 1, status=1
                ), label)
            devices = {}
            for seq, (key, label, product, pen, device_type, pool, status) in enumerate([
                ("CAM", "双通道测试摄像头", 1, "G", None, None, 1 if i == 1 else 0),
                ("ENV-A", "育肥舍环境监测仪", 3, "A", 5, None, 1),
                ("ENV-B", "保育舍环境监测仪", 3, "B", 5, None, 1),
                ("LEVEL-D", "化粪池液位计", 4, "D", 2, 1, 1),
                ("LEVEL-W", "污水池液位计", 4, "W", 2, 2, 1),
                ("FLOW", "污水流量计", 6, "W", 1, 2, 2 if i == 2 else 1)
            ], 1):
                serial = f"D10-{self.code}-{i}-{key}"
                address = 900000 + int(self.code[2:]) * 20 + i * 6 + seq
                device = self.add(
                    "biz_device", created, self.ref(), device_sn=serial,
                    device_name=f"【测试】{label}", product_id=products[product], product_type=product,
                    camera_type=2 if product == 1 else None, farm_id=farm, pen_id=pens[pen][0],
                    install_location=pens[pen][1], install_date=self.first.isoformat(),
                    status=status, monitor_enabled=0, protocol=3 if device_type else None,
                    device_type=device_type, device_addr=address if device_type else None,
                    pool_type=pool, last_heartbeat=now if status == 1 else None,
                    online_time=created if status == 1 else None, model=f"DEMO-{key}"
                )
                devices[key] = (device, serial, address, pen)
            camera, sn, _, _ = devices["CAM"]
            self.add("biz_camera_config", created, device_id=camera, device_sn=sn,
                     host="127.0.0.1", openapi_port=1, driver="http",
                     stream_url="/seed-demo/preview.mp4", stream_url_right="/seed-demo/preview.mp4",
                     status=0, verify_tls=1)
            for n, key in enumerate(("A", "B"), 1):
                self.add("biz_camera_preset", created, device_id=camera, device_sn=sn, preset_id=n,
                         preset_name=f"【测试】{pens[key][1]}", pen_id=pens[key][0],
                         settle_millis=800, sort_no=n, status=0)
            for alert_type, unit, cutoffs in [(3, "%", (72, 78, 86)), (5, "ppm", (16, 20, 24)), (7, "m", (1.9, 2.3, 2.6))]:
                self.add("biz_alert_rule", created, farm_id=farm, alert_type=alert_type,
                         threshold_type=3, low_max=cutoffs[0], mid_max=cutoffs[1], high_max=cutoffs[2],
                         unit=unit, rule_desc="【测试】模拟监测阈值（仅供页面展示）", status=0)
            points = {}
            for key, metrics in {
                "ENV-A": [("temperature", 1, "℃"), ("humidity", 1, "%"), ("ammonia", 2, "ppm"), ("hydrogen_sulfide", 3, "ppm")],
                "ENV-B": [("temperature", 1, "℃"), ("humidity", 1, "%"), ("ammonia", 2, "ppm"), ("hydrogen_sulfide", 3, "ppm")],
                "LEVEL-D": [("liquid_level", 4, "m")],
                "LEVEL-W": [("liquid_level", 4, "m")],
                "FLOW": [("flow_rate", 5, "m³/h")]
            }.items():
                for node, (metric, kind, unit) in enumerate(metrics, 1):
                    point_name = f"{pens[devices[key][3]][1]} {metric}"
                    point = self.add(
                        "biz_monitor_point", created, self.ref(), device_id=devices[key][0],
                        point_name=point_name, point_type=kind, node_id=node,
                        metric=metric, value_field="value", unit=unit, scale=1, offset=0, status=1
                    )
                    points[key, metric] = (point, point_name, kind, unit, node)
            self.farms.append((i, farm, pens, devices, points))

    def history(self, now):
        picture, movie = "/seed-demo/capture.jpg", "/seed-demo/preview.mp4"
        for n in range(10):
            day = self.first + timedelta(days=n)
            def at(hour, minute=0):
                target = datetime.combine(day, time(hour, minute))
                return min(target, max(datetime.combine(day, time()), now - timedelta(minutes=2))) if day == self.end and now.date() == day else target

            for i, farm, pens, devices, points in self.farms:
                def raw(key, metric, value, collected):
                    dev, _, address, pen = devices[key]
                    point, label, kind, unit, node = points[key, metric]
                    self.add(
                        "biz_monitor_data", collected, protocol=3, device_id=dev, device_addr=address,
                        farm_id=farm, pen_id=pens[pen][0], node_id=node, metric=metric,
                        value_field="value", data_type="number", raw_value=str(value),
                        numeric_value=value, unit=unit, record_time=collected, collect_time=collected
                    )
                    return point, label, kind, node

                for block, hour in enumerate((7, 10, 13, 15)):
                    # Retain distinct sample timestamps if run before the last sampling block.
                    collected = max(datetime.combine(day, time()) + timedelta(seconds=block), at(hour, 5) - timedelta(seconds=4 - block))
                    for pen_index, pen_key in enumerate(("A", "B")):
                        sensor = f"ENV-{pen_key}"
                        for metric, value in {
                            "temperature": round(19.8 + .42 * n + .5 * i + .9 * block - .8 * pen_index, 2),
                            "humidity": 54 + 2 * n + 3 * block + i + pen_index,
                            "ammonia": round(8.5 + n * .8 + block * 1.4 + pen_index, 2),
                            "hydrogen_sulfide": round(.35 + n*.13 + block*.18 + pen_index*.2, 2)
                        }.items():
                            point, name, kind, node = raw(sensor, metric, value, collected)
                            self.add(
                                "biz_env_data", collected, farm_id=farm, pen_id=pens[pen_key][0],
                                pen_name=pens[pen_key][1], point_id=point, point_name=name,
                                point_type=kind, node_id=node, collect_time=collected, **{metric: value}
                            )
                    for key, pool, level in [
                        ("LEVEL-D", 1, round(.95 + n*.10 + block*.08 + i*.12, 2)),
                        ("LEVEL-W", 2, round(1.3 + n*.10 + block*.09 + i*.15, 2))
                    ]:
                        raw(key, "liquid_level", level, collected)
                        self.add("biz_sewage_data", collected, farm_id=farm, pool_type=pool,
                                 flow_direction=0, collect_time=collected, liquid_level=level)
                for direction, hour, volume in [(1, 8, round(15 + i*2 + n*.45, 2)), (2, 12, round(8 + i + n*.55, 2))]:
                    collected = max(datetime.combine(day, time()) + timedelta(seconds=direction), at(hour, 10) - timedelta(seconds=direction))
                    flow = round(volume * 1.5, 2)
                    raw("FLOW", "flow_rate", flow, collected)
                    self.add("biz_sewage_data", collected, farm_id=farm, pool_type=2,
                             flow_direction=direction, collect_time=collected, flow_rate=flow,
                             discharge_volume=volume,
                             dung_increase=volume if direction == 1 else 0,
                             dung_decrease=volume if direction == 2 else 0)

                gate, gate_name = pens["G"]
                for kind, hour, count in [(1, 8, 10+i+n), (2, 14, 5+i+n)]:
                    recorded = at(hour, 25)
                    reviewed = (n+i+kind) % 3 != 0
                    record = self.add(
                        "biz_entry_exit_record", recorded, self.ref(), record_no=self.number("EE", i, n, kind),
                        farm_id=farm, pen_id=gate, pen_name=gate_name, record_type=kind,
                        ai_count=count+1, final_count=count if reviewed else None,
                        manual_review=int(reviewed), check_status=int(reviewed),
                        check_user_name="测试复核员" if reviewed else None, check_time=recorded if reviewed else None,
                        record_time=recorded, image_url=picture
                    )
                    camera, serial, _, _ = devices["CAM"]
                    self.add(
                        "biz_ai_count_task", recorded, task_id=self.number("TASK-EE", i, n, kind), task_type=1,
                        biz_type=1, biz_id=record, device_id=serial, farm_id=farm, pen_id=gate,
                        pen_name=gate_name, status="COMPLETED", pig_count=count+1, progress=100,
                        result_url=picture, start_time=recorded-timedelta(seconds=8), finish_time=recorded,
                        request_body=json.dumps({"synthetic": True})
                    )

                recorded = at(15, 20)
                counts = [140+i*21+n*3, 88+i*12+n*2]
                reviewed = (n+i) % 4 != 0
                count = sum(counts)
                stock = self.add(
                    "biz_stock_record", recorded, self.ref(), record_no=self.number("ST", i, n),
                    farm_id=farm, scope_type=1, scope_desc="全场盘点", total_ai_count=count+2,
                    total_final_count=count if reviewed else None, last_count=count-5,
                    ratio=round(500/(count-5), 2), record_time=recorded, check_status=int(reviewed),
                    check_user_name="测试复核员" if reviewed else None, check_time=recorded if reviewed else None
                )
                for idx, key in enumerate(("A", "B")):
                    count_pen = counts[idx]
                    difference = 3-idx
                    self.add(
                        "biz_stock_detail", recorded, record_id=stock, farm_id=farm, pen_id=pens[key][0],
                        pen_name=pens[key][1], ai_count=count_pen+1, final_count=count_pen if reviewed else count_pen+1,
                        last_count=count_pen-difference, ratio=round(100*difference/(count_pen-difference), 2),
                        manual_review=int(reviewed), record_time=recorded, video_url=movie
                    )
                camera, serial, _, _ = devices["CAM"]
                task = self.add(
                    "biz_ai_count_task", recorded, self.ref(), task_id=self.number("TASK-ST", i, n),
                    task_type=1, biz_type=2, biz_id=stock, device_id=serial, farm_id=farm, pen_id=pens["A"][0],
                    pen_name=pens["A"][1], status="COMPLETED", pig_count=counts[0]+1,
                    image_pig_count=counts[0]+1, progress=100, result_url=picture,
                    start_time=recorded-timedelta(seconds=10), finish_time=recorded
                )
                self.add(
                    "biz_camera_alarm", recorded, alarm_no=self.number("CAM", i, n),
                    alarm_source="CAMERA_WEBHOOK", alarm_type="INTRUSION" if n % 2 else "PERIMETER",
                    camera_type=2, device_id=camera, device_sn=serial, farm_id=farm,
                    pen_id=pens["A"][0], pen_name=pens["A"][1], alarm_time=recorded-timedelta(seconds=10),
                    snapshot_url=picture, image_task_id=task, image_pig_count=counts[0]+1,
                    image_result="【测试】模拟图片识别完成", entry_exit=0, trigger_video=0, status="IMAGE_DONE",
                    start_time=recorded-timedelta(seconds=10), finish_time=recorded,
                    raw_payload=json.dumps({"synthetic": True})
                )
                self.add(
                    "biz_device_maintain", at(10, 10), device_id=devices["ENV-A"][0],
                    device_sn=devices["ENV-A"][1], maintain_type=n%4+1, maintain_user="测试运维员",
                    maintain_content="【测试】检查传感器、设备连接与采集精度",
                    maintain_time=at(10, 10), result="模拟巡检完成" if n % 3 else None,
                    status=1 if n % 3 else 0
                )
                for seq, (kind, label, pen) in enumerate([(3, "猪舍湿度偏高", "A"), (5, "氨气浓度超标", "B"), (7, "污水池液位预警", "W")], 1):
                    event = at(13+seq, 10)
                    status = (n+i+seq)%3
                    alert = self.add(
                        "biz_alert", event, self.ref(), alert_no=self.number("AL", i, n, seq),
                        alert_type=kind, alert_level=(n+seq)%3+1, farm_id=farm,
                        pen_id=pens[pen][0], pen_name=pens[pen][1],
                        alert_content=f"【测试】{label}，请核查现场并记录处理结果",
                        alert_value={3: 80+n, 5: 19+n*.6, 7: 2.2+n*.05}[kind],
                        threshold_value={3: "≥78%", 5: "≥19 ppm", 7: "≥2.2 m"}[kind],
                        unit={3: "%", 5: "ppm", 7: "m"}[kind], alert_time=event, status=status,
                        responsible_name="测试处置员" if status else None,
                        handle_time=event if status else None,
                        handle_result="已完成模拟处置" if status else None,
                        verify_status=1 if status == 2 else 0,
                        verify_time=event if status == 2 else None,
                        verify_user_name="测试核实员" if status == 2 else None
                    )
                work_type = (n+i) % 3 + 1
                checked = (n+i) % 3 != 0
                work = self.add(
                    "biz_work_record", at(9, 15), self.ref(), farm_id=farm, pen_id=pens["A"][0],
                    pen_name=pens["A"][1], work_type=work_type, image_url=picture,
                    record_time=at(9, 15), audit_type=work_type if checked else None,
                    audit_status=int(checked), audit_user_name="测试审核员" if checked else None,
                    audit_time=at(10, 20) if checked else None
                )
                for kind, source in [(1, work), (2, alert)]:
                    status = [2, 3, 4][(n+i+kind) % 3]
                    started = at(11, 25) if kind == 1 else at(16, 12)
                    if day == self.end:
                        status = 1
                        started = max(started, now - timedelta(minutes=3))
                    deadline = started + timedelta(minutes=60)
                    self.add(
                        "biz_work_order", started, order_no=self.number("WO", i, n, kind),
                        work_type=kind, source_type=2 if kind == 1 else 1, source_id=source,
                        farm_id=farm, pen_id=pens["A"][0] if kind == 1 else pens["W"][0],
                        pen_name=pens["A"][1] if kind == 1 else pens["W"][1],
                        problem_desc="【测试】检查栏舍防护设施" if kind == 1 else "【测试】复核污水池高液位",
                        image_url=picture, handler_name="测试处置员", handle_limit=60,
                        start_time=started, deadline=deadline, status=status,
                        end_time=started+timedelta(minutes=30 if status == 2 else 75) if status in (2, 4) else None,
                        handle_result="模拟处置完成，复查通过" if status in (2,4) else None,
                        handle_image=picture if status in (2,4) else None
                    )

            report_kind = n%3+1
            report_label = {1: "周报", 2: "月报", 3: "季报"}[report_kind]
            self.add(
                "biz_env_report", at(15, 40), report_type=report_kind, report_name=f"【测试】养殖监管分析{report_label} {day}",
                period_start=(day-timedelta(days={1:6,2:29,3:89}[report_kind])).isoformat(),
                period_end=day.isoformat(), file_url="/seed-demo/environment-report.txt",
                content=f"{day} 模拟报告。包含两家测试养殖场的进出栏、存栏、环境采集、排污及预警处置样本。", status=1
            )

    def emit(self, now):
        marker = self.literal(self.marker)
        print("USE pig_governance;")
        print("SET NAMES utf8mb4; SET time_zone = '+08:00';")
        print("SELECT GET_LOCK('pig_governance:test_seed_10_days', 10) INTO @seed_lock;")
        print("CREATE TEMPORARY TABLE seed_guard (ok INT NOT NULL CHECK (ok = 1));")
        for i in (1, 2):
            print(f"""SELECT f.org_id, f.longitude, f.latitude
INTO @seed_org_{i}, @seed_lon_{i}, @seed_lat_{i}
FROM biz_farm f JOIN sys_org o ON o.id=f.org_id AND o.del_flag=0 AND o.status=1
WHERE f.del_flag=0 AND f.status=1 AND f.farm_code NOT LIKE 'D10-%'
ORDER BY f.id LIMIT 1 OFFSET {i - 1};""")
        print("SET @seed_org_2 = COALESCE(@seed_org_2, @seed_org_1);")
        print("SET @seed_lon_1 = @seed_lon_1 + 0.008, @seed_lat_1 = @seed_lat_1 + 0.006;")
        print("SET @seed_lon_2 = COALESCE(@seed_lon_2, @seed_lon_1) - 0.008, @seed_lat_2 = COALESCE(@seed_lat_2, @seed_lat_1) - 0.006;")
        print(f"""INSERT INTO seed_guard VALUES (IF(@seed_lock=1 AND @seed_org_1 IS NOT NULL AND NOT EXISTS (
SELECT 1 FROM biz_farm WHERE create_by={marker}
),1,0));""")
        print("START TRANSACTION;")
        self.reference_data(now)
        self.history(now)
        for table, expected in self.tables.items():
            print(f"INSERT INTO seed_guard SELECT IF(COUNT(*) = {expected}, 1, 0) FROM `{table}` WHERE create_by={marker};")
        for table, column in {
            "biz_ai_count_task": "finish_time", "biz_alert": "alert_time",
            "biz_camera_alarm": "finish_time", "biz_device_maintain": "maintain_time",
            "biz_entry_exit_record": "record_time", "biz_env_data": "collect_time",
            "biz_env_report": "period_end", "biz_monitor_data": "collect_time",
            "biz_sewage_data": "collect_time", "biz_stock_detail": "record_time",
            "biz_stock_record": "record_time", "biz_work_order": "start_time",
            "biz_work_record": "record_time",
        }.items():
            print(f"INSERT INTO seed_guard SELECT IF(COUNT(DISTINCT DATE(`{column}`)) = 10, 1, 0) FROM `{table}` WHERE create_by={marker};")
        print("COMMIT; DO RELEASE_LOCK('pig_governance:test_seed_10_days');")
        print("\nUNION ALL\n".join(
            f"SELECT '{table}' AS business_table, COUNT(*) AS inserted_rows FROM `{table}` WHERE create_by={marker}"
            for table in sorted(self.tables)
        ) + ";")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--end-date", type=date.fromisoformat, help="last sample day, default today in China")
    args = parser.parse_args()
    now = datetime.now(ZoneInfo("Asia/Shanghai")).replace(tzinfo=None, microsecond=0)
    end = args.end_date or now.date()
    if end > now.date():
        parser.error("end date must not be in the future")
    if end != now.date():
        now = datetime.combine(end, time(16, 45))
    Seed(end).emit(now)


if __name__ == "__main__":
    main()
