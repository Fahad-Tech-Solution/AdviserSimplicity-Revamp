import React from 'react';

/* ───────────────────────────────────────────────────────────────
 * Age-triggered strategy alerts for the Annual Review "What's Changed" step.
 * Ported from renderRQAgeAlerts / renderAddressAlerts / renderHomeLoanAlerts
 * in AdviserSimplicity_Review (17).html.
 *
 * ONLY place that knows the shape of selectedReviewAllData.personalDetails
 * is getPeople() below — adjust the field names there if yours differ.
 * ─────────────────────────────────────────────────────────────── */

const pick = (obj, keys) => {
    for (const k of keys) if (obj?.[k] !== undefined && obj?.[k] !== null && obj?.[k] !== '') return obj[k];
    return undefined;
};

const NAME_KEYS = ['name', 'Name', 'fullName', 'preferredName', 'clientPreferredName', 'partnerPreferredName', 'firstName', 'first_name'];
const DOB_KEYS = ['dob', 'DOB', 'clientDOB', 'partnerDOB', 'dateOfBirth', 'DateOfBirth', 'date_of_birth', 'birthDate', 'Date of Birth'];
const AGE_KEYS = ['age', 'Age'];

// Parses "12/16/1960" (MM/DD/YYYY, as shown in Personal Details), "1960-12-16" and Date objects.
const parseDob = (v) => {
    if (!v) return null;
    if (v instanceof Date) return isNaN(v) ? null : v;
    if (typeof v?.toDate === 'function') {
        const converted = v.toDate();
        return converted instanceof Date && !isNaN(converted) ? converted : null;
    }
    if (typeof v?.format === 'function') {
        const converted = v.toDate?.();
        if (converted instanceof Date && !isNaN(converted)) return converted;
    }
    const str = String(v).trim();
    const us = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (us) return new Date(+us[3], +us[1] - 1, +us[2]);
    const d = new Date(str);
    return isNaN(d) ? null : d;
};

export const ageFromDob = (dob) => {
    const b = parseDob(dob);
    if (!b) return null;
    const n = new Date();
    let age = n.getFullYear() - b.getFullYear();
    const m = n.getMonth() - b.getMonth();
    if (m < 0 || (m === 0 && n.getDate() < b.getDate())) age--;
    return age;
};

export const monthsFromDob = (dob) => {
    const b = parseDob(dob);
    if (!b) return null;
    const n = new Date();
    let months = (n.getFullYear() - b.getFullYear()) * 12 + (n.getMonth() - b.getMonth());
    if (n.getDate() < b.getDate()) months--;
    return months;
};

const toPerson = (src, fallbackName) => {
    if (!src || typeof src !== 'object') return null;
    const dob = pick(src, DOB_KEYS);
    const rawAge = pick(src, AGE_KEYS);
    const age = dob ? ageFromDob(dob) : (rawAge !== undefined ? Number(rawAge) : null);
    if (age === null || Number.isNaN(age)) return null;
    const months = dob ? monthsFromDob(dob) : age * 12;
    const name = String(pick(src, NAME_KEYS) || fallbackName).trim();
    return { name, age, months };
};

const roleOf = (rec, key = '') => {
    const r = String(pick(rec, ['owner', 'Owner', 'type', 'role', 'relationship']) || key).toLowerCase();
    if (r.includes('partner') || r.includes('spouse')) return 'partner';
    if (r.includes('client')) return 'client';
    return null;
};

/**
 * Returns [{name, age, months}] for client (+ partner if present).
 * Accepts: {client:{...}, partner:{...}} | [{owner:'Client',...},{owner:'Partner',...}]
 *          | flat {clientName, clientDob, partnerName, partnerDob}
 */
export const getPeople = (personalDetails) => {
    const pd = personalDetails || {};
    let client = null, partner = null;

    // Array of rows (table-style, like the Personal Details grid)
    const rows = Array.isArray(pd) ? pd : null;
    if (rows) {
        rows.forEach((r, i) => {
            const role = roleOf(r) || (i === 0 ? 'client' : 'partner');
            if (role === 'client') client = client || toPerson(r, 'Client');
            else partner = partner || toPerson(r, 'Partner');
        });
    } else {
        // Nested objects keyed client/partner (any casing / suffix e.g. clientDetails)
        Object.keys(pd).forEach((k) => {
            const v = pd[k];
            if (v && typeof v === 'object' && !Array.isArray(v)) {
                const role = roleOf(v, k);
                if (role === 'client') client = client || toPerson(v, 'Client');
                if (role === 'partner') partner = partner || toPerson(v, 'Partner');
            }
        });
        // Flat keys
        if (!client) client = toPerson({
            name: pick(pd, ['clientName', 'clientPreferredName', 'clientFirstName', 'name']),
            dob: pick(pd, ['clientDob', 'clientDOB', 'clientDateOfBirth', 'dob', 'dateOfBirth']),
            age: pick(pd, ['clientAge', 'age']),
        }, 'Client');
        if (!partner) partner = toPerson({
            name: pick(pd, ['partnerName', 'partnerPreferredName', 'partnerFirstName']),
            dob: pick(pd, ['partnerDob', 'partnerDOB', 'partnerDateOfBirth']),
            age: pick(pd, ['partnerAge']),
        }, 'Partner');
    }
    return [client, partner].filter(Boolean);
};

const join = (list) => list.join(' and ');

/**
 * Builds the list of alerts. Each: { key, type, icon, title, body(JSX) }
 * answers = current form values (employment / address / homeLoan).
 */
export const buildAgeAlerts = (personalDetails, answers = {}) => {
    const people = getPeople(personalDetails);
    const alerts = [];

    // 1. Age 60+ and employment changed → condition of release / ABP
    if (answers.employment === 'Yes') {
        people.filter(p => p.age >= 60).forEach(p =>
            alerts.push({
                key: `cor-${p.name}`, question: 'top', type: 'warning', icon: '🏦',
                title: `${p.name} is age ${p.age} — Potential Condition of Release`,
                body: <>As {p.name} is aged 60 or over, if they have left their previous employer they may have satisfied a <em>condition of release</em>. This means they may be eligible to commence an <strong>Account-Based Pension (ABP)</strong> with their superannuation savings, allowing tax-free investment earnings and potentially tax-free pension payments. Consider discussing this strategy as part of the review.</>,
            }));
    }

    // 2. Age 65–73 → recontribution strategy
    people.filter(p => p.age >= 65 && p.age <= 73).forEach(p =>
        alerts.push({
            key: `recon-${p.name}`, question: 'top', type: 'success', icon: '♻️',
            title: `${p.name} is age ${p.age} — Recontribution Strategy`,
            body: <>Consider a recontribution strategy to reduce the taxable component of superannuation, which may benefit estate planning and reduce tax on death benefits for non-tax-dependants. Withdraw from the taxable component (tax-free after age 60) and recontribute it as a non-concessional contribution to convert it to tax-free component — available up until age 75, subject to the Total Super Balance test and contribution caps.</>,
        }));

    // 3. Age 74 → last NCC bring-forward
    people.filter(p => p.age === 74).forEach(p =>
        alerts.push({
            key: `ncc74-${p.name}`, question: 'top', type: 'warning', icon: '⏳',
            title: `${p.name} is age 74 — Final Opportunity for Non-Concessional Contribution`,
            body: <>
                At age 74, this is the <strong>last year</strong> {p.name} can use the <strong>bring-forward rule</strong> to make a Non-Concessional Contribution (NCC) of up to <strong>$390,000</strong> in a single year (3-year bring-forward, subject to Total Super Balance on 30 June of the prior year being below $1.66M). After turning 75, NCCs are no longer permitted.<br /><br />
                Consider two key strategies:<br />
                &nbsp;• <strong>Cash injection</strong> — contribute up to $390,000 of surplus cash or non-super assets into the tax-advantaged super environment.<br />
                &nbsp;• <strong>One last recontribution</strong> — withdraw up to $390,000 from the taxable component (tax-free after 60) and recontribute it as an NCC to convert it to tax-free component.<br /><br />
                <strong>Action required:</strong> Confirm {p.name}'s Total Super Balance at 30 June of the prior financial year and decide whether a cash contribution, a recontribution, or both should be implemented before this window closes.
            </>,
        }));

    // 4. Age Pension — one household prompt (within 12 months of 67, or over)
    const qualifying = people
        .map(p => ({ ...p, monthsTo67: 67 * 12 - p.months, over: p.months >= 67 * 12 }))
        .filter(p => p.over || (p.monthsTo67 >= 0 && p.monthsTo67 <= 12));
    if (qualifying.length) {
        let who;
        if (qualifying.length === 1) {
            const q = qualifying[0];
            who = q.over ? `${q.name} is 67 or over`
                : q.monthsTo67 === 0 ? `${q.name} is now 67`
                    : `${q.name} turns 67 in ${q.monthsTo67} month${q.monthsTo67 !== 1 ? 's' : ''}`;
        } else {
            who = `${join(qualifying.map(q => q.name))} are at or over Age Pension age (67)`;
        }
        alerts.push({
            key: 'age-pension', question: 'top', type: 'warning', icon: '🏛️',
            title: `${who} — Age Pension Eligibility`,
            body: <>
                Age Pension eligibility age is 67. Discuss whether a full or part Age Pension applies based on the assets and income tests, and whether a formal Centrelink assessment is recommended.<br /><br />
                <strong>If not eligible for the Age Pension</strong> — consider the <strong>Commonwealth Seniors Health Card (CSHC)</strong>, which provides cheaper PBS medicines, bulk-billed GP visits and other concessions. The person must be of Age Pension age but <em>not</em> receiving the Age Pension, and meet an income test. The threshold is updated annually — confirm the current limit with Services Australia.
            </>,
        });
    }

    // 5. Address changed + 55+ → downsizer + 90-day rule
    if (answers.address === 'Yes') {
        const elig = people.filter(p => p.age >= 55);
        if (elig.length) {
            const who = join(elig.map(p => `${p.name} (age ${p.age})`));
            const verb = elig.length > 1 ? 'are' : 'is';
            alerts.push({
                key: 'downsizer', question: 'address', type: 'success', icon: '🏡',
                title: `Downsizer Contribution Opportunity — ${who}`,
                body: <>
                    As {who} {verb} aged 55 or over and the address has changed, this may indicate the sale of a family home. If the property was owned for 10+ years and was the principal place of residence, they may be eligible to make a <strong>Downsizer Contribution</strong> of up to <strong>$300,000 each</strong> into superannuation, regardless of the usual contribution caps and work test requirements. This is a significant opportunity to boost superannuation balances in retirement.<br /><br />
                    <strong>Action required:</strong> Confirm whether the property was sold (or is being sold), the expected proceeds, and whether the client wishes to explore this strategy.
                </>,
            });
            alerts.push({
                key: 'downsizer-90', question: 'address', type: 'warning', icon: '📅',
                title: '⚠️ Confirm Settlement Date — 90-Day Rule Applies',
                body: <>
                    Downsizer contributions must be made within <strong>90 days of settlement</strong> (i.e. the date of change of ownership, not contract date). Missing this deadline will result in the contribution being rejected by the super fund.<br /><br />
                    <strong>Action required:</strong> Please confirm the settlement date with the client. The contribution must be received by the fund within 90 days of settlement. If settlement is approaching, prioritise lodgement of the Downsizer Contribution Into Super form (NAT 75073) with the fund before funds are transferred.
                </>,
            });
        }
    }

    // 6. Inheritance = Yes and age 60+ → non-concessional contribution
    if (answers.inheritance === 'Yes') {
        const eligible = people.filter((person) => person.age >= 60);
        if (eligible.length) {
            const who = join(eligible.map((person) => `${person.name} (age ${person.age})`));
            const over65 = eligible.filter((person) => person.age >= 65);
            const between = eligible.filter((person) => person.age < 65);
            const releaseNotes = [];
            if (over65.length) {
                const names = join(over65.map((person) => person.name));
                releaseNotes.push(`As ${names} ${over65.length > 1 ? 'are' : 'is'} aged 65 or over, a condition of release has automatically been met, so the money is fully accessible if required.`);
            }
            if (between.length) {
                const names = join(between.map((person) => person.name));
                releaseNotes.push(`As ${names} ${between.length > 1 ? 'are' : 'is'} aged 60–64, they may have met a condition of release — for example on retirement or ceasing an employment arrangement — in which case the money would be accessible if required.`);
            }
            alerts.push({
                key: 'inheritance-ncc',
                question: 'inheritance',
                type: 'success',
                icon: '🪙',
                title: `Non-Concessional Contribution Opportunity — ${who}`,
                body: <>
                    As {who} {eligible.length > 1 ? 'are' : 'is'} aged 60 or over and an inheritance is expected within 12 months, consider directing some or all of the proceeds into superannuation as a <strong>non-concessional contribution (NCC)</strong> to grow wealth in a low-tax environment.<br /><br />
                    &nbsp;• <strong>Annual NCC cap</strong> of <strong>$130,000</strong> each per financial year<br />
                    &nbsp;• <strong>Bring-forward rule</strong> — up to <strong>$390,000</strong> each over three years if under 75 and total super balance allows<br />
                    &nbsp;• <strong>Spouse contribution splitting</strong> — equalise balances across both members where beneficial<br />
                    &nbsp;• <strong>Withdrawal and recontribution</strong> — reduce the taxable component of super for estate-planning and death-benefits tax<br />
                    &nbsp;• <strong>Age-75 cut-off</strong> — non-concessional contributions generally cannot be made from age 75 (downsizer aside)<br />
                    &nbsp;• <strong>Confirm total super balance (TSB)</strong> — eligibility and available cap space depend on each member&apos;s TSB at 30 June
                    {releaseNotes.length ? <><br /><br />{releaseNotes.join(' ')}</> : null}
                    <br /><br />
                    <strong>Action required:</strong> Confirm the expected amount and timing, each member&apos;s total super balance, and whether the client wishes to explore an NCC strategy for the proceeds.
                </>,
            });
        }
    }

    // 7. Home loan = Yes → ABP drawdown (65+) / TTR (60–64)
    if (answers.homeLoan === 'Yes') {
        const abp = people.filter(p => p.age >= 65);
        const ttr = people.filter(p => p.age >= 60 && p.age < 65);
        if (abp.length) {
            const who = join(abp.map(p => `${p.name} (age ${p.age})`));
            alerts.push({
                key: 'abp-loan', question: 'homeLoan', type: 'warning', icon: '⚡',
                title: `Account Based Pension Drawdown Strategy — ${who}`,
                body: <>
                    As {who} {abp.length > 1 ? 'are' : 'is'} aged 65 or over and still carrying a home loan, an <strong>Account Based Pension ABP drawdown strategy</strong> may be worth exploring to accelerate debt reduction.<br /><br />
                    The strategy works by:<br />
                    &nbsp;• Drawing pension payments from an <strong>Account Based Pension</strong> — investment earnings within the pension phase are <strong>tax-free</strong> and pension payments are <strong>tax-free</strong> after age 60<br />
                    &nbsp;• Using those pension payments to make <strong>additional repayments</strong> on the home loan, reducing interest costs and shortening the loan term<br />
                    &nbsp;•At age 65+, a condition of release is automatically satisfied regardless of employment status, allowing full and flexible access to superannuation<br /><br />
                    This strategy can be highly effective when there is a meaningful super balance available and a home loan with several years remaining.<br /><br />
                    <strong>Action required:</strong> Discuss with {who} whether an ABP drawdown strategy should be modelled as part of this review, including the impact on super balance, loan repayment timeline, and overall cash flow.
                </>,
            });
        }
        if (ttr.length) {
            const who = join(ttr.map(p => `${p.name} (age ${p.age})`));
            alerts.push({
                key: 'ttr-loan', question: 'homeLoan', type: 'warning', icon: '⚡',
                title: `TTR Strategy Opportunity — ${who}`,
                body: <>
                    As {who} {ttr.length > 1 ? 'are' : 'is'} aged 60 or over and still carrying a home loan, a <strong>Transition to Retirement (TTR)</strong> strategy may be worth exploring to accelerate debt reduction.<br /><br />
                    The strategy works by:<br />
                    &nbsp;• Commencing a <strong>TTR Income Stream</strong> from superannuation (accessible from age 60 without needing to retire), receiving pension payments <strong>tax-free</strong><br />
                    &nbsp;• Using those pension payments to make <strong>additional repayments</strong> on the home loan, reducing interest costs and shortening the loan term<br />
                    &nbsp;• Simultaneously increasing <strong>salary sacrifice</strong> contributions into super to replace the withdrawn funds, reducing assessable income and potentially reducing income tax<br /><br />
                    This strategy can be particularly effective when there is meaningful super balance available and a home loan with several years remaining.<br />
                    <strong>Action required:</strong> Discuss with {who} whether a TTR strategy should be modelled as part of this review, including the impact on super balance, loan repayment timeline, and overall cash flow.
                </>,
            });
        }
    }

    return alerts;
};

/** question === 'top' → page-top block (HTML #rq-age-alerts); otherwise under that question card (#rq-address-alerts, #rq-homeloan-alerts). */
export const alertsForQuestion = (alerts, questionKey) => alerts.filter(a => a.question === questionKey);