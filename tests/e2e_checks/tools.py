"""The tools: saved answers, the payslip check, what the chat is told."""
import re

from .common import profile, seed, settle, stored


def check_tool_answers(page, check):
    """Answers in the refund and rights tools survive a reload."""
    page.evaluate("() => { location.hash = 'tool-refund' }")
    settle(page)
    page.click('[data-rf="1"]')
    page.evaluate("() => { location.hash = 'tool-rights' }")
    settle(page)
    page.click('[data-ev]')
    settle(page)
    page.reload()
    settle(page)
    s = stored(page)
    check(s.get('rf', [None, None])[1] is True, 'refund tool: answer lost after reload')
    check(len(s.get('ev', [])) == 1, 'rights tool: chosen event lost after reload')
    page.evaluate("() => { location.hash = 'tool-refund' }")
    settle(page)
    check(page.get_attribute('[data-rf="1"]', 'aria-checked') == 'true', 'refund tool: saved answer not shown')
    # money on the table: one question at a time; a "yes" is saved, a "no" is not
    page.evaluate("() => { location.hash = 'tool-money' }")
    settle(page)
    if page.locator('[data-mqre]').count():
        page.click('[data-mqre]')
    page.click('[data-mqa="1"]')
    page.click('[data-mqa="0"]')
    settle(page)
    check(len(stored(page).get('mq', [])) == 1, f"money tool: answers not saved: {stored(page).get('mq')}")
    check(page.locator('#mqQ').count() == 1, 'money tool: third question not shown')
    # refund tracker: employers, a document and the status of the oldest open year survive a reload
    page.evaluate("() => { location.hash = 'tool-rguide' }")
    settle(page)
    y = page.get_attribute('[data-rgy]', 'data-rgy')
    page.evaluate(f"() => document.querySelector('[data-rgy=\"{y}\"]').open = true")
    warns = lambda: page.locator(f'[data-rgy="{y}"] .flag.warn').count()  # noqa: E731
    page.click(f'[data-rge="{y}:1"]')
    before = warns()
    page.click(f'[data-rge="{y}:2"]')
    check(warns() == before + 1, 'refund tracker: no debt warning for two employers')
    page.click(f'[data-rgg="{y}:106"]')
    page.click(f'[data-rgs="{y}:2"]')
    settle(page)
    page.reload()
    settle(page)
    g = (stored(page).get('rg') or {}).get(y, {})
    check(g.get('e') == 2 and g.get('s') == 2 and g.get('g', {}).get('106') == 1, f'refund tracker: year {y} lost after reload: {g}')
    page.evaluate(f"() => document.querySelector('[data-rgy=\"{y}\"]').open = true")
    check(page.get_attribute(f'[data-rgs="{y}:2"]', 'aria-checked') == 'true', 'refund tracker: saved status not shown')


def check_slip_terms(page, check):
    """Payslip check, more terms: an unclear line keeps the rebuilt net open; classified as a
    deduction it explains the gap; "why?" opens a locked lesson as a preview and coming back
    keeps the input; "clear" removes it."""
    page.evaluate("() => { location.hash = 'tool-slip' }")
    settle(page)
    page.click('#slipSample')
    page.evaluate("() => { document.getElementById('slipX').open = true }")
    page.click('[data-xadd]')
    page.fill('[data-xl="0"] [data-xk="label"]', 'ועד')
    page.fill('[data-xl="0"] [data-xk="amount"]', '50')
    page.click('#slipGo')
    settle(page)
    kp = page.locator('.recbox .kpis b')
    check(kp.count() == 3 and '8,108.22' in kp.nth(0).inner_text(), 'slip terms: reported net missing')
    check(not any(ch.isdigit() for ch in kp.nth(1).inner_text()), 'slip terms: an unclear line should leave the rebuilt net unknown')
    check(page.locator('#slipAsk').count() == 1, 'slip terms: no question for payroll about the unclear line')
    page.select_option('[data-xl="0"] [data-xk="kind"]', 'ded')
    page.click('#slipGo')
    settle(page)
    check('8,058.22' in kp.nth(1).inner_text() and '50' in kp.nth(2).inner_text(), f'slip terms: deduction not counted: {kp.nth(1).inner_text()} / {kp.nth(2).inner_text()}')
    # the global split: 9,370.88 agreed including 370.88 global matches base 9,000 + overtime 370.88
    page.fill('[data-x="agreed"]', '9370.88')
    page.fill('[data-x="global"]', '370.88')
    page.click('[data-xinc="1"]')
    page.click('#slipGo')
    settle(page)
    check(page.locator('.recbox .tri').count() == 1, 'slip terms: split-pay box missing')
    why = page.locator('.recbox [data-why]').first
    lesson = why.get_attribute('data-why')
    before = stored(page).get('xp')
    why.click()
    settle(page)
    check(page.is_visible('#lesson'), f'slip terms: "why" did not open {lesson}')
    page.evaluate('NETO.back()')
    settle(page)
    check(page.input_value('[data-f="gross"]') == '9820.88', 'slip terms: input lost after the lesson')
    check(stored(page).get('xp') == before, 'slip terms: opening a lesson from the tool must not add points')
    page.click('#slipClear')
    settle(page)
    check(page.input_value('[data-f="gross"]') == '' and page.locator('#slipRes *').count() == 0, 'slip terms: clear left data on the page')


def check_slip_xray(page, check):
    """Payslip X-ray: lines read from a PDF (fed through the test hook) are grouped by kind; a row
    opens to its explanation and its lesson opens without points; an unknown row fills the
    dictionary search; the dictionary finds a line by its printed name; "clear" removes it all."""
    page.evaluate("() => { location.hash = 'tool-slip' }")
    settle(page)
    check(page.locator('#slipDict').count() == 1 and page.locator('#slipXr .xr').count() == 0, 'slip x-ray: dictionary missing or x-ray shown with no file')
    page.evaluate("""() => NETO.slipX([
      [{x: 500, s: 'שכר יסוד'}, {x: 400, s: '160'}, {x: 350, s: '9,000.00'}, {x: 300, s: 'מס הכנסה'}, {x: 200, s: '450.00'}],
      [{x: 500, s: 'דמי הבראה'}, {x: 300, s: '418.00'}],
      [{x: 500, s: 'פנסיה עובד'}, {x: 300, s: '540.00'}],
      [{x: 500, s: 'קרן חיסכון פרטית'}, {x: 300, s: '120.00'}],
      [{x: 500, s: 'מספר עובד'}, {x: 300, s: '12345'}],
      [{x: 500, s: 'נטו לתשלום'}, {x: 300, s: '8,428.00'}]])""")
    settle(page)
    rows = page.locator('#slipXr .xrs > .xr:not(.xrq)')
    check(rows.count() == 5, f'slip x-ray: expected 5 known rows, got {rows.count()}')
    check(page.locator('#slipXr .xrg').count() == 4, f'slip x-ray: expected 4 groups, got {page.locator("#slipXr .xrg").count()}')
    check(page.locator('#slipXr .xrq').count() == 1, 'slip x-ray: the unknown money line should be listed once (and the employee number not at all)')
    first = rows.first
    first.locator('summary').click()
    settle(page)
    check(first.locator('.xrb').is_visible(), 'slip x-ray: a row did not open')
    why = page.locator('#slipXr .xrb [data-why]:visible').first
    if why.count():
        before = stored(page).get('xp')
        why.click()
        settle(page)
        check(page.is_visible('#lesson'), 'slip x-ray: lesson button did not open the lesson')
        page.evaluate('NETO.back()')
        settle(page)
        check(stored(page).get('xp') == before, 'slip x-ray: opening a lesson from the x-ray must not add points')
        check(page.locator('#slipXr .xr').count() > 0, 'slip x-ray: rows lost after the lesson')
    else:
        check(False, 'slip x-ray: no lesson button in an open row')
    page.evaluate("() => { document.querySelector('#slipXr .xru').open = true }")
    page.click('#slipXr [data-xq]')
    settle(page)
    check(page.input_value('#slipDq') == 'קרן חיסכון פרטית', 'slip x-ray: "look up" did not fill the dictionary search')
    page.fill('#slipDq', 'דמי הבראה')
    settle(page)
    check(page.locator('#slipDr .xr').count() >= 1 and page.locator('#slipDr details[open] .xrb').is_visible(), 'slip x-ray: dictionary did not find recreation pay')
    page.fill('#slipDq', 'zzzz')
    settle(page)
    check(page.locator('#slipDr .xr').count() == 0 and page.locator('#slipDr .hint').count() == 1, 'slip x-ray: no "not found" hint')
    page.click('#slipClear')
    settle(page)
    check(page.locator('#slipXr .xr').count() == 0 and page.input_value('#slipDq') == '', 'slip x-ray: clear left the x-ray or the search on the page')


def tiny_pdf(pages=2):
    """a minimal valid PDF with a line of text on each page (for the payslip reader)"""
    objs = ['<< /Type /Catalog /Pages 2 0 R >>', None, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    kids = []
    for i in range(pages):
        text = f'BT /F1 18 Tf 72 700 Td (Net pay {8000 + i}.00) Tj ET'
        objs.append(f'<< /Length {len(text)} >>\nstream\n{text}\nendstream')
        objs.append(f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents {len(objs)} 0 R /Resources << /Font << /F1 3 0 R >> >> >>')
        kids.append(f'{len(objs)} 0 R')
    objs[1] = f'<< /Type /Pages /Kids [{" ".join(kids)}] /Count {pages} >>'
    out, offs = b'%PDF-1.4\n', []
    for n, o in enumerate(objs, 1):
        offs.append(len(out))
        out += f'{n} 0 obj\n{o}\nendobj\n'.encode()
    x = len(out)
    out += f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n'.encode()
    out += b''.join(f'{o:010d} 00000 n \n'.encode() for o in offs)
    out += f'trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{x}\n%%EOF\n'.encode()
    return out


def check_slip_pdf(page, check):
    """the payslip check reads a PDF with pdf.js from the app's own files (vendor/pdfjs/)"""
    page.evaluate("() => { location.hash = 'tool-slip' }")
    settle(page)
    page.set_input_files('#slipFile', files=[{'name': 'slip.pdf', 'mimeType': 'application/pdf', 'buffer': tiny_pdf(2)}])
    try:
        page.wait_for_selector('#slipPrev canvas', timeout=15000)
    except Exception:  # the reader did not load or could not read the file
        check(False, f'slip pdf: no page preview; message: {page.text_content("#slipMsg")}')
        return
    page.click('#slipClear')
    settle(page)


def check_chat_prompt(browser, lang, check):
    """What the assistant is told: the official figures from RATES in the page's language, and today's date,
    so it knows which figures are current (no model is called)."""
    page = browser.new_page()
    page.add_init_script("""window.claude = { use: (n) => Promise.resolve(n !== 'sample' ? null
      : (msgs) => { window.__asked = msgs[0].content; return Promise.resolve({ text: 'ok' }); }) };""")
    seed(page, profile(lang))
    page.fill('#askIn', '106?')
    page.press('#askIn', 'Enter')
    settle(page)
    asked = page.evaluate("window.__asked || ''")
    il = page.evaluate("new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date())")
    check(f' {il} (' in asked, f'chat: the assistant is not told the date {il}: {asked[-300:]!r}')
    check('{{' not in asked and '}}' not in asked and 'undefined' not in asked, f'chat: a figure was not filled in: {asked!r}')
    if lang != 'he':
        left = re.findall(r'[^.\n]*[\u05d0-\u05ea][^.\n]*', asked)
        check(not left, f'chat: Hebrew left in the instructions: {left!r}')
    page.close()
