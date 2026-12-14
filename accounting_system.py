#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
=============================================================================
نظام حسابات الفواتير والعمولات قبل الضريبة (Pre-Tax Invoicing & Commission Ledger)
=============================================================================
الوصف:
برنامج حسابات مخصص لحساب فواتير العملاء والعمولات على المبالغ قبل الضريبة (القيمة الأساسية)،
وتجميع فواتير كل عميل طول الشهر واستخراج كشف حساب ومطالبة شهرية مجمعة بسيريال فريد
مفصلة بأرقام الفواتير واسم الشركة المصدرة والإجمالي.

طريقة الحساب:
1. إجمالي الفاتورة = المبلغ قبل الضريبة + ضريبة القيمة المضافة 14%
2. عمولة المستخدم / أتعاب الخدمة = المبلغ قبل الضريبة × (نسبة العمولة ÷ 100)
(المحاسبة تتم فقط على المبلغ قبل الضريبة كما طلبت تماماً).

المتطلبات:
- Python 3.8+ (مكتبات قياسية مدمجة: sqlite3, datetime, csv, os, sys)
- اختياري لتنسيق الجداول: pip install tabulate openpyxl
=============================================================================
"""

import sqlite3
import datetime
import os
import sys
import csv

DB_NAME = "accounting_pre_tax.db"


def get_connection():
    """إنشاء أو الاتصال بقاعدة بيانات SQLite المحلية"""
    conn = sqlite3.connect(DB_NAME)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    """تهيئة جداول قاعدة البيانات"""
    conn = get_connection()
    cursor = conn.cursor()

    # جدول الشركات المصدرة للفواتير (الشركات اللي بتخرج الفاتورة)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS companies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        tax_number TEXT,
        commercial_register TEXT,
        phone TEXT,
        address TEXT
    );
    """)

    # جدول العملاء
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS clients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        phone TEXT,
        tax_number TEXT,
        default_commission_rate REAL DEFAULT 2.5,
        notes TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    """)

    # جدول الفواتير
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS invoices (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        invoice_number TEXT NOT NULL UNIQUE, -- سيريال / رقم الفاتورة
        invoice_date TEXT NOT NULL,         -- تاريخ الفاتورة (YYYY-MM-DD)
        client_id INTEGER NOT NULL,         -- العميل
        company_id INTEGER NOT NULL,        -- الشركة المخرجة للفاتورة
        description TEXT,                   -- بيان الأصناف أو التوريد
        amount_before_tax REAL NOT NULL,    -- المبلغ قبل الضريبة
        tax_rate REAL DEFAULT 14.0,         -- نسبة الضريبة (افتراضي 14%)
        tax_amount REAL NOT NULL,           -- قيمة الضريبة
        total_amount REAL NOT NULL,         -- الإجمالي شامل الضريبة
        commission_rate REAL NOT NULL,      -- نسبة العمولة على المبلغ قبل الضريبة
        commission_amount REAL NOT NULL,    -- قيمة العمولة المستحقة
        notes TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (client_id) REFERENCES clients (id),
        FOREIGN KEY (company_id) REFERENCES companies (id)
    );
    """)

    # جدول السدادات والدفعات
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_id INTEGER NOT NULL,
        payment_date TEXT NOT NULL,
        amount REAL NOT NULL,
        payment_method TEXT,
        reference_number TEXT,
        notes TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (client_id) REFERENCES clients (id)
    );
    """)

    conn.commit()
    conn.close()


def seed_sample_data():
    """إضافة بيانات أولية تجريبية إن كانت قاعدة البيانات فارغة"""
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT COUNT(*) FROM companies")
    if cursor.fetchone()[0] == 0:
        cursor.execute("""
        INSERT INTO companies (name, tax_number, commercial_register, phone)
        VALUES 
        ('شركة الأمل للتوريدات والمقاولات ش.م.م', '492-817-302', '108422', '01098877665'),
        ('المتحدة للصناعات الهندسية والتجارة', '315-992-140', '85419', '01122334455'),
        ('الفرسان لمواد البناء والتجهيزات', '620-145-883', '142090', '01233445566')
        """)

    cursor.execute("SELECT COUNT(*) FROM clients")
    if cursor.fetchone()[0] == 0:
        cursor.execute("""
        INSERT INTO clients (name, phone, default_commission_rate, notes)
        VALUES 
        ('مؤسسة النصر للمقاولات (م/ أحمد فؤاد)', '01001234567', 2.5, 'حساب شهري نسبة 2.5% قبل الضريبة'),
        ('شركة الصفا للاستيراد والتصدير', '01119876543', 3.0, 'توريد خامات ومعدات - عمولة 3%'),
        ('دار النور للإنشاءات والتطوير', '01224567890', 2.0, 'توريد حديد وأسمنت - عمولة 2%')
        """)

    cursor.execute("SELECT COUNT(*) FROM invoices")
    if cursor.fetchone()[0] == 0:
        invoices = [
            ('INV-2026-8801', '2026-11-01', 1, 1, 'توريد كابلات وقواطع ضغط عالي', 1000000.0, 14.0, 140000.0, 1140000.0, 2.5, 25000.0, 'محاسبة قبل الضريبة'),
            ('INV-2026-8809', '2026-11-03', 1, 2, 'توريد لوحات توزيع رئيسية ومحولات', 1500000.0, 14.0, 210000.0, 1710000.0, 2.5, 37500.0, 'فاتورة المتحدة'),
            ('INV-2026-8842', '2026-11-04', 1, 1, 'أعمال تمديدات ومواسير صلب مجلفن', 800000.0, 14.0, 112000.0, 912000.0, 2.5, 20000.0, 'دفعة ثانية من الأمل'),
            ('INV-2026-8850', '2026-11-04', 2, 3, 'توريد عوازل ومستلزمات خرسانية', 600000.0, 14.0, 84000.0, 684000.0, 3.0, 18000.0, 'فاتورة الفرسان'),
            ('INV-2026-8877', '2026-11-05', 2, 1, 'توريد حديد تسليح ومعدات ربط', 2000000.0, 14.0, 280000.0, 2280000.0, 3.0, 60000.0, 'توريد حديد')
        ]
        cursor.executemany("""
        INSERT INTO invoices (
            invoice_number, invoice_date, client_id, company_id, description,
            amount_before_tax, tax_rate, tax_amount, total_amount,
            commission_rate, commission_amount, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, invoices)

    cursor.execute("SELECT COUNT(*) FROM payments")
    if cursor.fetchone()[0] == 0:
        cursor.execute("""
        INSERT INTO payments (client_id, payment_date, amount, payment_method, reference_number, notes)
        VALUES 
        (1, '2026-11-02', 25000.0, 'bank_transfer', 'TXN-994102', 'سداد عمولة فاتورة رقم INV-2026-8801'),
        (2, '2026-11-04', 18000.0, 'instapay', 'INSTA-88401', 'سداد عمولة فاتورة الفرسان')
        """)

    conn.commit()
    conn.close()


def add_company():
    """إضافة شركة مخرجة للفاتورة"""
    print("\\n--- إضافة شركة مخرجة للفاتورة جديدة ---")
    name = input("اسم الشركة المصدرة: ").strip()
    if not name:
        print("اسم الشركة مطلوب.")
        return
    tax_number = input("رقم البطاقة الضريبية (اختياري): ").strip()
    comm_reg = input("رقم السجل التجاري (اختياري): ").strip()
    phone = input("رقم الهاتف (اختياري): ").strip()
    address = input("العنوان (اختياري): ").strip()

    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
        INSERT INTO companies (name, tax_number, commercial_register, phone, address)
        VALUES (?, ?, ?, ?, ?)
        """, (name, tax_number, comm_reg, phone, address))
        conn.commit()
        print(f"تمت إضافة الشركة '{name}' بنجاح!")
    except sqlite3.IntegrityError:
        print("هذه الشركة موجودة بالفعل في النظام.")
    finally:
        conn.close()


def add_client():
    """إضافة عميل جديد"""
    print("\\n--- إضافة عميل جديد ---")
    name = input("اسم العميل / الشركة المستلمة: ").strip()
    if not name:
        print("اسم العميل مطلوب.")
        return
    phone = input("رقم الهاتف / الواتساب: ").strip()
    tax_number = input("البطاقة الضريبية (اختياري): ").strip()
    rate_str = input("نسبة المحاسبة الافتراضية قبل الضريبة % [افتراضي 2.5]: ").strip()
    default_rate = float(rate_str) if rate_str else 2.5
    notes = input("ملاحظات: ").strip()

    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("""
        INSERT INTO clients (name, phone, tax_number, default_commission_rate, notes)
        VALUES (?, ?, ?, ?, ?)
        """, (name, phone, tax_number, default_rate, notes))
        conn.commit()
        print(f"تمت إضافة العميل '{name}' بنسبة عمولة {default_rate}% بنجاح!")
    except sqlite3.IntegrityError:
        print("هذا العميل مسجل مسبقاً.")
    finally:
        conn.close()


def add_invoice():
    """تسجيل فاتورة جديدة وتطبيق الحسبة قبل الضريبة"""
    print("\\n--- تسجيل فاتورة جديدة وتطبيق الحسبة قبل الضريبة ---")
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT id, name, default_commission_rate FROM clients")
    clients = cursor.fetchall()
    if not clients:
        print("لا يوجد عملاء مسجلين. يرجى إضافة عميل أولاً.")
        conn.close()
        return

    print("قائمة العملاء:")
    for c in clients:
        print(f"  [{c['id']}] {c['name']} (نسبة المحاسبة: {c['default_commission_rate']}%)")
    client_id = int(input("اختر رقم العميل: ").strip())

    cursor.execute("SELECT * FROM clients WHERE id = ?", (client_id,))
    selected_client = cursor.fetchone()
    if not selected_client:
        print("العميل غير موجود.")
        conn.close()
        return

    cursor.execute("SELECT id, name FROM companies")
    companies = cursor.fetchall()
    if not companies:
        print("لا توجد شركات مخرجة للفواتير مسجلة. يرجى إضافة شركة أولاً.")
        conn.close()
        return

    print("\\nقائمة الشركات المخرجة للفواتير:")
    for comp in companies:
        print(f"  [{comp['id']}] {comp['name']}")
    company_id = int(input("اختر رقم الشركة المخرجة للفاتورة: ").strip())

    invoice_number = input("\\nرقم الفاتورة / السيريال (مثال: INV-2026-9001): ").strip()
    if not invoice_number:
        print("سيريال الفاتورة مطلوب.")
        conn.close()
        return

    date_str = input(f"تاريخ الفاتورة (YYYY-MM-DD) [افتراضي اليوم {datetime.date.today()}]: ").strip()
    invoice_date = date_str if date_str else str(datetime.date.today())

    description = input("بيان الفاتورة / الأصناف: ").strip()

    amount_str = input("المبلغ قبل الضريبة (جنيه) [مثال: 1000000]: ").strip()
    try:
        amount_before_tax = float(amount_str)
    except ValueError:
        print("المبلغ غير صحيح.")
        conn.close()
        return

    tax_rate_str = input("نسبة ضريبة القيمة المضافة % [افتراضي 14]: ").strip()
    tax_rate = float(tax_rate_str) if tax_rate_str else 14.0

    comm_rate_str = input(f"نسبة عمولتك على المبلغ قبل الضريبة % [افتراضي {selected_client['default_commission_rate']}%]: ").strip()
    commission_rate = float(comm_rate_str) if comm_rate_str else selected_client['default_commission_rate']

    notes = input("ملاحظات إضافية: ").strip()

    tax_amount = round(amount_before_tax * (tax_rate / 100.0), 2)
    total_amount = round(amount_before_tax + tax_amount, 2)
    commission_amount = round(amount_before_tax * (commission_rate / 100.0), 2)

    print("\\n" + "=" * 50)
    print("ملخص احتساب الفاتورة:")
    print(f"  المبلغ قبل الضريبة:   {amount_before_tax:,.2f} ج.م")
    print(f"  قيمة الضريبة ({tax_rate}%):  {tax_amount:,.2f} ج.م")
    print(f"  إجمالي الفاتورة:      {total_amount:,.2f} ج.م")
    print(f"  نسبة عمولتك (قبل الضريبة): {commission_rate}%")
    print(f"  عمولتك المستحقة:      {commission_amount:,.2f} ج.م")
    print("=" * 50)

    confirm = input("هل تؤكد حفظ الفاتورة وإضافتها لحساب العميل؟ (y/n): ").strip().lower()
    if confirm in ['y', 'yes', 'نعم']:
        try:
            cursor.execute("""
            INSERT INTO invoices (
                invoice_number, invoice_date, client_id, company_id, description,
                amount_before_tax, tax_rate, tax_amount, total_amount,
                commission_rate, commission_amount, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                invoice_number, invoice_date, client_id, company_id, description,
                amount_before_tax, tax_rate, tax_amount, total_amount,
                commission_rate, commission_amount, notes
            ))
            conn.commit()
            print(f"تم حفظ الفاتورة بنجاح وإضافتها تلقائياً لحساب {selected_client['name']}!")
        except sqlite3.IntegrityError:
            print("رقم/سيريال الفاتورة هذا مسجل من قبل.")
    else:
        print("تم إلغاء الحفظ.")

    conn.close()


def add_payment():
    """تسجيل سداد عمولة أو دفعة من العميل"""
    print("\\n--- تسجيل دفعة / سداد عمولة من العميل ---")
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT id, name FROM clients")
    clients = cursor.fetchall()
    for c in clients:
        print(f"  [{c['id']}] {c['name']}")
    client_id = int(input("اختر رقم العميل: ").strip())

    amount = float(input("مبلغ الدفعة المسددة (جنيه): ").strip())
    date_str = input(f"تاريخ السداد (YYYY-MM-DD) [افتراضي {datetime.date.today()}]: ").strip()
    payment_date = date_str if date_str else str(datetime.date.today())

    print("طريقة السداد: 1. تحويل بنكي  2. إنستاباي  3. كاش  4. شيك")
    method_choice = input("اختر الطريقة [1-4]: ").strip()
    method_map = {'1': 'bank_transfer', '2': 'instapay', '3': 'cash', '4': 'cheque'}
    method = method_map.get(method_choice, 'cash')

    ref = input("رقم الإيصال / المرجع: ").strip()
    notes = input("ملاحظات: ").strip()

    cursor.execute("""
    INSERT INTO payments (client_id, payment_date, amount, payment_method, reference_number, notes)
    VALUES (?, ?, ?, ?, ?, ?)
    """, (client_id, payment_date, amount, method, ref, notes))
    conn.commit()
    conn.close()
    print(f"تم تسجيل دفعة بقيمة {amount:,.2f} ج.م وخصمها من رصيد العميل!")


def generate_monthly_claim():
    """توليد كشف حساب ومطالبة شهرية مجمعة للعميل"""
    print("\\n--- توليد كشف حساب ومطالبة شهرية مجمعة للعميل ---")
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT id, name, phone FROM clients")
    clients = cursor.fetchall()
    for c in clients:
        print(f"  [{c['id']}] {c['name']}")
    client_id = int(input("اختر رقم العميل: ").strip())

    current_year_month = datetime.date.today().strftime("%Y-%m")
    month_input = input(f"أدخل الشهر بصيغة YYYY-MM [افتراضي {current_year_month}]: ").strip()
    selected_month = month_input if month_input else current_year_month

    cursor.execute("SELECT * FROM clients WHERE id = ?", (client_id,))
    client = cursor.fetchone()

    cursor.execute("""
    SELECT 
        inv.id,
        inv.invoice_number,
        inv.invoice_date,
        inv.description,
        inv.amount_before_tax,
        inv.tax_rate,
        inv.tax_amount,
        inv.total_amount,
        inv.commission_rate,
        inv.commission_amount,
        comp.id as company_id,
        comp.name as company_name,
        comp.tax_number as company_tax_number
    FROM invoices inv
    JOIN companies comp ON inv.company_id = comp.id
    WHERE inv.client_id = ? 
      AND inv.invoice_date LIKE ?
    ORDER BY inv.invoice_date ASC, inv.id ASC
    """, (client_id, f"{selected_month}%"))
    invoices = cursor.fetchall()

    if not invoices:
        print(f"لا توجد فواتير مسجلة للعميل '{client['name']}' في شهر {selected_month}.")
        conn.close()
        return

    cursor.execute("""
    SELECT SUM(amount) FROM payments 
    WHERE client_id = ? AND payment_date LIKE ?
    """, (client_id, f"{selected_month}%"))
    paid_result = cursor.fetchone()[0]
    total_paid_in_month = paid_result if paid_result else 0.0

    clean_month = selected_month.replace("-", "")
    claim_serial = f"CLM-{clean_month}-C{client_id:02d}-{len(invoices):03d}"

    companies_summary = {}
    total_before_tax = 0.0
    total_tax = 0.0
    total_with_tax = 0.0
    total_commission = 0.0

    for inv in invoices:
        comp_name = inv['company_name']
        if comp_name not in companies_summary:
            companies_summary[comp_name] = {
                'tax_number': inv['company_tax_number'],
                'count': 0,
                'before_tax': 0.0,
                'tax': 0.0,
                'with_tax': 0.0,
                'commission': 0.0
            }
        companies_summary[comp_name]['count'] += 1
        companies_summary[comp_name]['before_tax'] += inv['amount_before_tax']
        companies_summary[comp_name]['tax'] += inv['tax_amount']
        companies_summary[comp_name]['with_tax'] += inv['total_amount']
        companies_summary[comp_name]['commission'] += inv['commission_amount']

        total_before_tax += inv['amount_before_tax']
        total_tax += inv['tax_amount']
        total_with_tax += inv['total_amount']
        total_commission += inv['commission_amount']

    # حساب الرصيد المرحّل قبل الشهر المحدد (Previous Balance)
    cursor.execute("""
    SELECT COALESCE(SUM(commission_amount), 0) FROM invoices 
    WHERE client_id = ? AND invoice_date < ?
    """, (client_id, f"{selected_month}-01"))
    prev_commission = cursor.fetchone()[0] or 0.0

    cursor.execute("""
    SELECT COALESCE(SUM(amount), 0) FROM payments 
    WHERE client_id = ? AND payment_date < ?
    """, (client_id, f"{selected_month}-01"))
    prev_paid = cursor.fetchone()[0] or 0.0

    previous_balance = round(prev_commission - prev_paid, 2)
    net_balance_due = round(total_commission + previous_balance - total_paid_in_month, 2)

    print("\\n" + "=" * 80)
    print(f"               كشف حساب ومطالبة عمولات شهرية مجمعة")
    print(f"               سيريال المطالبة: {claim_serial}")
    print("=" * 80)
    print(f"العميل:          {client['name']}")
    print(f"الهاتف:          {client['phone']}")
    print(f"الشهر المحاسبي:   {selected_month}")
    print(f"تاريخ الإصدار:    {datetime.date.today()}")
    print("-" * 80)

    print("\\n[1] إجمالي الفواتير مجمعة باسم الشركات المصدرة:")
    print(f"{'الشركة المصدرة للفاتورة':<35} | {'عدد':<4} | {'قبل الضريبة (ج.م)':<16} | {'الضريبة 14%':<14} | {'العمولة المستحقة':<16}")
    print("-" * 85)
    for comp_name, data in companies_summary.items():
        print(f"{comp_name[:34]:<35} | {data['count']:<4} | {data['before_tax']:>15,.2f} | {data['tax']:>13,.2f} | {data['commission']:>15,.2f}")
    print("-" * 85)

    print("\\n[2] تفصيل فواتير الشهر (سيريال كل فاتورة وبياناتها قبل الضريبة):")
    print(f"{'سيريال الفاتورة':<16} | {'التاريخ':<10} | {'الشركة المصدرة':<22} | {'قبل الضريبة':<14} | {'النسبة':<6} | {'العمولة'}")
    print("-" * 85)
    for inv in invoices:
        print(f"{inv['invoice_number']:<16} | {inv['invoice_date']:<10} | {inv['company_name'][:20]:<22} | {inv['amount_before_tax']:>13,.2f} | {inv['commission_rate']:>5}% | {inv['commission_amount']:>12,.2f} ج.م")
    print("-" * 85)

    print("\\n" + "=" * 50)
    print("ملخص الحساب المالي للمطالبة:")
    print(f"  إجمالي فواتير الشهر قبل الضريبة:   {total_before_tax:>15,.2f} ج.م")
    print(f"  إجمالي قيمة الضريبة (14%):        {total_tax:>15,.2f} ج.م")
    print(f"  إجمالي الفواتير شاملة الضريبة:    {total_with_tax:>15,.2f} ج.م")
    print(f"  --------------------------------------------------")
    print(f"  إجمالي أتعاب/عمولة قبل الضريبة:    {total_commission:>15,.2f} ج.م")
    print(f"  الرصيد المرحّل السابق:             {previous_balance:>15,.2f} ج.م")
    print(f"  إجمالي المسدد خلال الشهر:          {total_paid_in_month:>15,.2f} ج.م")
    print(f"  صافي الرصيد المستحق والمطلوب سداده: {net_balance_due:>15,.2f} ج.م")
    print("=" * 50)

    export = input("\\nهل تريد تصدير كشف الحساب لملف CSV؟ (y/n): ").strip().lower()
    if export in ['y', 'yes', 'نعم']:
        filename = f"statement_{claim_serial}.csv"
        with open(filename, mode='w', newline='', encoding='utf-8-sig') as f:
            writer = csv.writer(f)
            writer.writerow(["كشف حساب ومطالبة شهرية", claim_serial])
            writer.writerow(["العميل", client['name'], "الهاتف", client['phone']])
            writer.writerow(["الشهر", selected_month, "تاريخ الاستخراج", str(datetime.date.today())])
            writer.writerow([])
            writer.writerow(["سيريال الفاتورة", "تاريخ الفاتورة", "الشركة المصدرة", "بيان الفاتورة", "المبلغ قبل الضريبة", "قيمة الضريبة", "إجمالي الفاتورة", "نسبة العمولة", "قيمة العمولة المستحقة"])
            for inv in invoices:
                writer.writerow([
                    inv['invoice_number'],
                    inv['invoice_date'],
                    inv['company_name'],
                    inv['description'],
                    inv['amount_before_tax'],
                    inv['tax_amount'],
                    inv['total_amount'],
                    f"{inv['commission_rate']}%",
                    inv['commission_amount']
                ])
            writer.writerow([])
            writer.writerow(["الإجمالي قبل الضريبة", total_before_tax])
            writer.writerow(["إجمالي الضريبة 14%", total_tax])
            writer.writerow(["إجمالي الفواتير شامل الضريبة", total_with_tax])
            writer.writerow(["إجمالي العمولة المستحقة للشهر", total_commission])
            writer.writerow(["الرصيد المرحّل السابق", previous_balance])
            writer.writerow(["المسدد خلال الشهر", total_paid_in_month])
            writer.writerow(["الصافي المستحق", net_balance_due])
        print(f"تم تصدير كشف الحساب بنجاح إلى الملف: {filename}")

    conn.close()


def list_clients_summary():
    """عرض أرصدة وحسابات جميع العملاء وتراكم الفواتير طول الشهر"""
    print("\\n--- أرصدة وحسابات العملاء المجمعة ---")
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
    SELECT 
        c.id,
        c.name,
        c.phone,
        c.default_commission_rate,
        COUNT(inv.id) as invoice_count,
        COALESCE(SUM(inv.amount_before_tax), 0) as total_before_tax,
        COALESCE(SUM(inv.commission_amount), 0) as total_commission,
        COALESCE(p.total_paid, 0) as total_paid
    FROM clients c
    LEFT JOIN invoices inv ON c.id = inv.client_id
    LEFT JOIN (
        SELECT client_id, SUM(amount) as total_paid FROM payments GROUP BY client_id
    ) p ON c.id = p.client_id
    GROUP BY c.id
    ORDER BY total_commission DESC
    """)
    rows = cursor.fetchall()

    print(f"{'العميل':<30} | {'فواتير':<6} | {'إجمالي قبل الضريبة':<18} | {'إجمالي العمولة':<16} | {'المسدد':<14} | {'المتبقي'}")
    print("-" * 105)
    for r in rows:
        remaining = r['total_commission'] - r['total_paid']
        print(f"{r['name'][:29]:<30} | {r['invoice_count']:<6} | {r['total_before_tax']:>17,.2f} | {r['total_commission']:>15,.2f} | {r['total_paid']:>13,.2f} | {remaining:>14,.2f} ج.م")
    print("-" * 105)
    conn.close()


def main_menu():
    """القائمة الرئيسية للبرنامج"""
    init_db()
    seed_sample_data()

    while True:
        print("\\n" + "=" * 55)
        print("    نظام حسابات الفواتير والعمولات قبل الضريبة")
        print("=" * 55)
        print("1. تسجيل فاتورة جديدة وتطبيق الحسبة قبل الضريبة")
        print("2. توليد كشف حساب ومطالبة شهرية مجمعة للعميل (بالسيريال والشركات)")
        print("3. عرض أرصدة وتراكم حسابات جميع العملاء")
        print("4. تسجيل دفعة / سداد عمولة من عميل")
        print("5. إضافة عميل جديد")
        print("6. إضافة شركة مصدرة للفواتير")
        print("7. خروج")
        print("=" * 55)

        choice = input("اختر رقم العملية [1-7]: ").strip()
        if choice == '1':
            add_invoice()
        elif choice == '2':
            generate_monthly_claim()
        elif choice == '3':
            list_clients_summary()
        elif choice == '4':
            add_payment()
        elif choice == '5':
            add_client()
        elif choice == '6':
            add_company()
        elif choice == '7':
            print("شكراً لاستخدامك نظام الحسابات. بالتوفيق يا ريس!")
            sys.exit(0)
        else:
            print("خيار غير صحيح، يرجى الاختيار من 1 إلى 7.")


if __name__ == "__main__":
    main_menu()
