/**
 * Retirement adequacy projection.
 *
 * Inputs
 * - Rates (investment returns, Age Pension components, thresholds, deeming,
 *   assets taper) come from reviewData.reviewRateReference.
 * - Each person's extra withdrawal and frequency come from
 *   retirementAdequacyDetails.client / .partner. They are not read from
 *   agePensionProjection.
 * - agePensionProjection supplies the household means test and living expenses.
 *
 * One household solve produces the cashflow and, when expenses or extra
 * withdrawals are in play, both people's account-based pension rows. Client,
 * partner and cashflow therefore stay on the same balances.
 */

const PROJECTION_YEARS = 30;
const MINIMUM_SCHEDULE_YEARS = 40;

/** Qualifying age for Age Pension. Not stored on the rate reference. */
export const AGE_PENSION_AGE = 67;

/**
 * Statutory account-based pension minimum drawdown. The bound is exclusive:
 * under 65 is 4%, 65–74 is 5%, and so on. Not stored on the rate reference.
 */
const ABP_MINIMUM_RATES = [
    { maxAge: 65, rate: 0.04 },
    { maxAge: 75, rate: 0.05 },
    { maxAge: 80, rate: 0.06 },
    { maxAge: 85, rate: 0.07 },
    { maxAge: 90, rate: 0.09 },
    { maxAge: 95, rate: 0.11 },
    { maxAge: 999, rate: 0.14 },
];

/** Used only when an expected-return field is missing or blank. */
const FALLBACK_RISK_RETURNS = {
    'Cash Management': 3,
    Conservative: 3.8,
    'Moderately Conservative': 4.5,
    Balanced: 5,
    Growth: 6,
    'High Growth': 6.5,
};

const RISK_RETURN_KEYS = [
    ['Cash Management', 'Cash'],
    ['Conservative', 'Conservative'],
    ['Moderately Conservative', 'ModeratelyConservative'],
    ['Balanced', 'Balanced'],
    ['Growth', 'Growth'],
    ['High Growth', 'HighGrowth'],
];

export function parseNumber(value, fallback = 0) {
    if (value === null || value === undefined || value === '') return fallback;
    const parsed = Number(String(value).replace(/[^0-9.-]/g, ''));
    return Number.isFinite(parsed) ? parsed : fallback;
}

export function formatCurrency(value) {
    return `$${Math.round(value || 0).toLocaleString('en-AU')}`;
}

function getDate(value) {
    if (!value) return null;
    if (typeof value === 'string') {
        const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (match) {
            return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
        }
    }
    const date = typeof value?.toDate === 'function' ? value.toDate() : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

function getAgeAtDate(dateOfBirth, atDate) {
    const dob = getDate(dateOfBirth);
    if (!dob || !atDate) return null;

    let age = atDate.getFullYear() - dob.getFullYear();
    const birthdayHasPassed = atDate.getMonth() > dob.getMonth()
        || (atDate.getMonth() === dob.getMonth() && atDate.getDate() >= dob.getDate());
    if (!birthdayHasPassed) age -= 1;
    return age >= 0 ? age : null;
}

function getFinancialYearStart(fromDate = new Date()) {
    const year = fromDate.getMonth() >= 6 ? fromDate.getFullYear() : fromDate.getFullYear() - 1;
    return new Date(year, 6, 1);
}

function readPersonalDob(personalDetails, ownerKey) {
    const person = personalDetails?.[ownerKey] || {};
    return person.DOB || person.dob || person.clientDOB || person.partnerDOB || '';
}

function readIncludeAgePension(section = {}, projection = {}) {
    const value = section.includeAgePension ?? projection.includeAgePension;
    if (value === undefined || value === null || value === '') return true;
    if (typeof value === 'boolean') return value;
    const text = String(value).trim().toLowerCase();
    return !['no', 'false', '0', 'off'].includes(text);
}

/**
 * Percent fields on the rate reference are stored as "1.25%" or "3.25".
 * Returns the decimal rate (0.0125).
 */
function parsePercentDecimal(value) {
    return parseNumber(value) / 100;
}

export function readCalculationRates(reviewRateReference = {}) {
    const reference = reviewRateReference?.rateReference || {};
    const expectedReturn = reviewRateReference?.expectedReturn || {};
    const fullPension = reference.fullPensionComponents || {};
    const homeownerAssets = reference.assetsTestHomeowner || {};
    const nonHomeownerAssets = reference.assetsTestNonHomeowner || {};
    const incomeFreeAreas = reference.incomeTestFreeAreas || {};
    const deemingRates = reference.deemingRates || {};

    const riskReturns = {};
    RISK_RETURN_KEYS.forEach(([label, key]) => {
        riskReturns[label] = parseNumber(expectedReturn[key], FALLBACK_RISK_RETURNS[label]);
    });

    return {
        riskReturns,
        agePension: {
            singleBaseFn: parseNumber(fullPension.basisPayment?.client),
            singlePharmFn: parseNumber(fullPension.pharmaceuticalBenefit?.client),
            singleCleanFn: parseNumber(fullPension.cleanEnergySupplement?.client),
            coupleBaseFn: parseNumber(fullPension.basisPayment?.partner),
            couplePharmFn: parseNumber(fullPension.pharmaceuticalBenefit?.partner),
            coupleCleanFn: parseNumber(fullPension.cleanEnergySupplement?.partner),
            singleHomeLower: parseNumber(homeownerAssets.client?.lower),
            coupleHomeLower: parseNumber(homeownerAssets.partner?.lower),
            singleRentLower: parseNumber(nonHomeownerAssets.client?.lower),
            coupleRentLower: parseNumber(nonHomeownerAssets.partner?.lower),
            incomeFreeSingleFn: parseNumber(incomeFreeAreas.client),
            incomeFreeCoupleFn: parseNumber(incomeFreeAreas.partner),
            deemSingleThreshold: parseNumber(deemingRates.clientThreshold),
            deemCoupleThreshold: parseNumber(deemingRates.partnerThreshold),
            deemLowerRate: parsePercentDecimal(deemingRates.lowerRate),
            deemUpperRate: parsePercentDecimal(deemingRates.upperRate),
            assetsTaperPerThousandFn: parseNumber(reference.assetsTaper?.reductionRate),
        },
    };
}

function resolveAgeAtStart(person = {}, projectionStart) {
    const dob = person.DOB || person.dob;
    if (dob) {
        const ageAtStart = getAgeAtDate(dob, projectionStart);
        if (ageAtStart !== null) return ageAtStart;
    }

    const storedAge = parseNumber(person.age, NaN);
    if (!Number.isFinite(storedAge)) return null;

    const today = new Date();
    let yearGap = projectionStart.getFullYear() - today.getFullYear();
    const anniversaryPassed = projectionStart.getMonth() > today.getMonth()
        || (projectionStart.getMonth() === today.getMonth() && projectionStart.getDate() >= today.getDate());
    if (!anniversaryPassed) yearGap -= 1;
    return Math.max(0, Math.round(storedAge) + yearGap);
}

function getMinimumDrawdownRate(age) {
    if (age === null || age === undefined) return 0;
    return ABP_MINIMUM_RATES.find(({ maxAge }) => age < maxAge)?.rate ?? 0.14;
}

/**
 * Frequency codes:
 *  0  none
 * -2  year 1 only
 * -1  random, about one year in three
 *  N  every N years, including year 1
 */
function getWithdrawalFrequency(value) {
    const frequency = String(value || '').trim().toLowerCase();
    if (!frequency || frequency === 'none') return 0;
    if (frequency === 'once' || frequency === 'one-off' || frequency === 'year 1 only') return -2;
    if (frequency.includes('random')) return -1;
    if (frequency === 'every year' || frequency === 'annually' || frequency === '1') return 1;
    const everyYears = frequency.match(/every\s+(\d+)\s+years?/);
    if (everyYears) return Math.max(1, Number(everyYears[1]));
    const numericFrequency = Number(frequency);
    return Number.isInteger(numericFrequency) && numericFrequency > 0 ? numericFrequency : 0;
}

function withdrawalApplies(frequency, yearIndex, randomValue) {
    if (frequency === -2) return yearIndex === 0;
    if (frequency === -1) return randomValue < 0.34;
    if (frequency > 0) return yearIndex % frequency === 0;
    return false;
}

function nextRandomSeed(seed) {
    return (seed * 1103515245 + 12345) & 0x7fffffff;
}

function annualReturnRate(person, riskReturns) {
    const explicitReturn = parseNumber(person.investmentReturn, NaN);
    const percent = Number.isFinite(explicitReturn)
        ? explicitReturn
        : riskReturns[person.riskGoal] ?? riskReturns.Balanced;
    return percent / 100;
}

function buildMetrics(rows, startingBalance, nccTopUp, withdrawal, sustainedText = 'until depleted') {
    const firstRow = rows[0];
    const totalDrawn = rows.reduce((total, row) => total + (row.annualPayment || 0), 0);
    const effectiveStartingBalance = firstRow
        ? Math.max(0, firstRow.openingBalance + firstRow.topUp - firstRow.oneOffWithdrawal)
        : 0;

    let startingSubtext = `${formatCurrency(startingBalance)} starting balance`;
    if (nccTopUp > 0 && withdrawal > 0) {
        startingSubtext = `${formatCurrency(startingBalance)} + ${formatCurrency(nccTopUp)} top-up − ${formatCurrency(withdrawal)} withdrawal`;
    } else if (nccTopUp > 0) {
        startingSubtext = `${formatCurrency(startingBalance)} + ${formatCurrency(nccTopUp)} top-up`;
    } else if (withdrawal > 0) {
        startingSubtext = `${formatCurrency(startingBalance)} − ${formatCurrency(withdrawal)} withdrawal`;
    }

    return {
        startingBalance: formatCurrency(effectiveStartingBalance),
        startingSubtext,
        annualDrawdown: formatCurrency(firstRow?.annualPayment || 0),
        drawdownSubtext: 'first-year minimum payment',
        yearsSustained: rows.length ? String(rows.length) : '—',
        sustainedSubtext: rows.at(-1)?.closingBalance > 100 ? 'still has a balance' : sustainedText,
        totalDrawn: formatCurrency(totalDrawn),
        drawnSubtext: 'total minimum payments',
    };
}

function emptyMetrics(context) {
    return {
        ...buildMetrics([], 0, 0, 0, 'projection complete'),
        firstYearPension: '—',
        firstYearPensionSubtext: 'once Age Pension age',
        totalPension: formatCurrency(0),
        totalPensionSubtext: 'across projection',
        expensesMet: '—',
        expensesMetSubtext: '',
        firstYearPosition: '—',
        positionSubtext: 'surplus / (shortfall)',
        ...context,
    };
}

function presentPerson(result, expenseMode) {
    const baseline = !expenseMode && result.hasAdjustments ? result.baseline : null;
    const rows = result.rows.map((row, index) => ({
        ...row,
        balance: row.calculatedOpeningBalance,
        currentBalance: baseline
            ? baseline.rows[index]?.calculatedOpeningBalance ?? 0
            : row.calculatedOpeningBalance,
        yearLabel: `Yr ${row.year}`,
    }));

    return {
        rows,
        chartData: rows.map((row, index) => ({
            ...row,
            year: row.yearLabel,
            minimumBalance: expenseMode
                ? result.minimumRows?.[index]?.openingBalance ?? 0
                : row.balance,
            calculatedBalance: row.balance,
        })),
        chartMode: expenseMode ? 'expenses' : 'standard',
        metrics: buildMetrics(result.rows, result.startingBalance, result.nccTopUp, result.withdrawal),
        hasAdjustments: result.hasAdjustments,
    };
}

/**
 * Minimum-drawdown schedule for one account-based pension.
 * Used for the person charts when living expenses and extra withdrawals are both zero.
 */
function projectMinimumSchedule(person, pensionStartDate, rates, { applyAdjustments = true } = {}) {
    const startingBalance = Math.max(0, parseNumber(person.accountBasedPensionTotal));
    const nccTopUp = applyAdjustments ? Math.max(0, parseNumber(person.nccTopUp)) : 0;
    const topUpYearValue = parseInt(String(person.nccTopUpYear || '').replace(/\D/g, ''), 10);
    const topUpYear = Math.min(MINIMUM_SCHEDULE_YEARS, Math.max(1, topUpYearValue || 1));
    const withdrawal = applyAdjustments ? Math.max(0, parseNumber(person.withdrawalAmount)) : 0;
    const returnRate = annualReturnRate(person, rates.riskReturns);
    const projectionStart = getDate(pensionStartDate) || getFinancialYearStart();
    const ageAtStart = resolveAgeAtStart(person, projectionStart);
    const hasAdjustments = nccTopUp > 0 || withdrawal > 0;

    if (ageAtStart === null || (startingBalance <= 0 && nccTopUp <= 0 && withdrawal <= 0)) {
        return {
            rows: [],
            minimumRows: [],
            startingBalance,
            nccTopUp,
            withdrawal,
            hasAdjustments,
        };
    }

    const firstFinancialYear = projectionStart.getFullYear();
    const rows = [];
    let balance = startingBalance;

    for (let yearIndex = 0; yearIndex < MINIMUM_SCHEDULE_YEARS; yearIndex += 1) {
        const pendingTopUp = nccTopUp > 0 && yearIndex + 1 <= topUpYear;
        if (balance <= 0 && !pendingTopUp) break;

        const year = yearIndex + 1;
        const topUp = year === topUpYear ? nccTopUp : 0;
        const oneOffWithdrawal = year === 1 ? withdrawal : 0;
        const openingBalance = balance;
        const adjustedOpening = Math.max(0, openingBalance + topUp - oneOffWithdrawal);
        const age = ageAtStart + yearIndex;
        const minimumRate = getMinimumDrawdownRate(age);
        const earnings = adjustedOpening * returnRate;
        const annualPayment = Math.min(adjustedOpening + earnings, adjustedOpening * minimumRate);
        const closingBalance = Math.max(0, adjustedOpening + earnings - annualPayment);

        rows.push({
            key: String(year),
            year,
            financialYear: firstFinancialYear + year,
            age,
            openingBalance,
            calculatedOpeningBalance: adjustedOpening,
            topUp,
            oneOffWithdrawal,
            earnings,
            minimumRate,
            annualPayment,
            closingBalance,
        });
        balance = closingBalance;
    }

    const result = { rows, minimumRows: [], startingBalance, nccTopUp, withdrawal, hasAdjustments };
    if (applyAdjustments && hasAdjustments) {
        result.baseline = projectMinimumSchedule(person, pensionStartDate, rates, { applyAdjustments: false });
    }
    return result;
}

function buildPersonState(person, projectionStart, rates) {
    const startingBalance = Math.max(0, parseNumber(person.accountBasedPensionTotal));
    const nccTopUp = Math.max(0, parseNumber(person.nccTopUp));
    const topUpYearValue = parseInt(String(person.nccTopUpYear || '').replace(/\D/g, ''), 10);
    const topUpYear = Math.min(40, Math.max(1, topUpYearValue || 1));
    const nccOffset = nccTopUp > 0 ? Math.min(Math.max(0, topUpYear - 1), 39) : -1;
    const withdrawal = Math.max(0, parseNumber(person.withdrawalAmount));
    const ageAtStart = resolveAgeAtStart(person, projectionStart);
    const opening = ageAtStart === null
        ? 0
        : Math.max(0, startingBalance - withdrawal + (nccOffset === 0 ? nccTopUp : 0));

    return {
        startingBalance,
        nccTopUp,
        topUpYear,
        nccOffset,
        withdrawal,
        returnRate: annualReturnRate(person, rates.riskReturns),
        ageAtStart,
        extraWithdrawal: Math.max(0, parseNumber(person.extraWithdrawal)),
        withdrawalFrequency: getWithdrawalFrequency(person.withdrawalFrequency),
        opening,
        balance: opening,
        minimumBalance: opening,
        rows: [],
        minimumRows: [],
    };
}

function calculateAgePension({
    assessableAssets,
    financialAssets,
    isCouple,
    homeowner,
    indexation,
    eligibleCount,
    rates,
}) {
    const fullSingle = rates.singleBaseFn * 26 * indexation;
    const fullCoupleEach = rates.coupleBaseFn * 26 * indexation;
    const fullPension = isCouple ? fullCoupleEach * 2 : fullSingle;
    const lowerThreshold = homeowner
        ? (isCouple ? rates.coupleHomeLower : rates.singleHomeLower)
        : (isCouple ? rates.coupleRentLower : rates.singleRentLower);
    const assetsReduction = Math.min(
        Math.max(0, assessableAssets - lowerThreshold * indexation) / 1000 * rates.assetsTaperPerThousandFn * 26,
        fullPension,
    );
    const deemingThreshold = (isCouple ? rates.deemCoupleThreshold : rates.deemSingleThreshold) * indexation;
    const deemedIncome = Math.min(financialAssets, deemingThreshold) * rates.deemLowerRate
        + Math.max(0, financialAssets - deemingThreshold) * rates.deemUpperRate;
    const incomeFreeArea = (isCouple ? rates.incomeFreeCoupleFn : rates.incomeFreeSingleFn) * 26 * indexation;
    const incomeReduction = Math.min(Math.max(0, deemedIncome - incomeFreeArea) * 0.5, fullPension);
    const basis = Math.max(0, Math.min(fullPension - assetsReduction, fullPension - incomeReduction));
    const supplements = basis > 0
        ? (isCouple
            ? (rates.couplePharmFn + rates.coupleCleanFn) * 26 * 2
            : (rates.singlePharmFn + rates.singleCleanFn) * 26) * indexation
        : 0;
    const eligibleScale = isCouple ? Math.min(2, eligibleCount) / 2 : Number(eligibleCount > 0);

    return {
        deemedIncome,
        pension: (basis + supplements) * eligibleScale,
    };
}

function allocateByBalance(totalWanted, rooms, weights) {
    const roomTotal = rooms.reduce((total, value) => total + value, 0);
    const wanted = Math.min(Math.max(0, totalWanted), roomTotal);
    const weightTotal = weights.reduce((total, value) => total + value, 0);
    const shares = rooms.map((room, index) => {
        const share = weightTotal > 0
            ? weights[index] / weightTotal
            : (weights[index] > 0 ? 1 : 0);
        return Math.min(wanted * share, room);
    });

    let remaining = wanted - shares.reduce((total, value) => total + value, 0);
    if (remaining > 0.5) {
        rooms.forEach((room, index) => {
            if (remaining <= 0.5) return;
            const extra = Math.min(remaining, room - shares[index]);
            shares[index] += extra;
            remaining -= extra;
        });
    }
    return shares;
}

function readRetirementInputs(reviewData = {}) {
    const section = reviewData?.retirementAdequacyDetails || {};
    const projection = section.agePensionProjection || {};
    const personalDetails = reviewData?.personalDetails || {};
    const withDob = (ownerKey) => ({
        ...(section[ownerKey] || {}),
        DOB: readPersonalDob(personalDetails, ownerKey) || section[ownerKey]?.DOB || '',
    });

    const client = withDob('client');
    const partner = withDob('partner');
    const relationshipStatus = String(projection.relationshipStatus || 'Auto').toLowerCase();
    const owners = section.owner || personalDetails.owner || [];
    const isCouple = relationshipStatus.includes('couple')
        || (relationshipStatus.includes('auto') && owners.includes('partner'));

    const people = [client, partner];
    const hasPersonalExtra = people.some((person) => {
        const amount = parseNumber(person.extraWithdrawal);
        const frequency = getWithdrawalFrequency(person.withdrawalFrequency);
        return amount > 0 && frequency !== 0;
    });

    return {
        pensionStartDate: section.pensionStartDate,
        client,
        partner,
        isCouple,
        homeowner: String(projection.homeOwnership || 'homeowner').toLowerCase() === 'homeowner',
        personalAssets: Math.max(0, parseNumber(projection.personalAssets)),
        otherFinancialInvestments: Math.max(0, parseNumber(projection.otherFinancialInvestments)),
        annualLivingExpenses: Math.max(0, parseNumber(projection.annualLivingExpenses)),
        expensesIndexation: Math.max(0, parseNumber(projection.expensesIndexation, 2.5)) / 100,
        thresholdIndexation: Math.max(0, parseNumber(projection.thresholdIndexation, 2)) / 100,
        includeAgePension: readIncludeAgePension(section, projection),
        usesHouseholdDrawdown: parseNumber(projection.annualLivingExpenses) > 0 || hasPersonalExtra,
    };
}

/**
 * Household year:
 * 1. Add any non-concessional top-up that falls due (year 1 is already in the opening balance).
 * 2. Earn the account return and take the statutory minimum.
 * 3. Estimate Age Pension from those minimum-drawdown balances.
 * 4. Top up the drawdown, in proportion to each balance, until living expenses are met.
 * 5. Take each person's extra withdrawal from that person's own closing balance.
 * 6. Re-assess Age Pension on the balances actually left, and repeat until it settles.
 */
function projectHousehold(people, settings, rates) {
    const projectionStart = getDate(settings.pensionStartDate) || getFinancialYearStart();
    const anchorYear = projectionStart.getFullYear();
    const currentFinancialYear = getFinancialYearStart().getFullYear();
    const leadYears = Math.max(0, anchorYear - currentFinancialYear);
    const states = people.map((person) => buildPersonState(person, projectionStart, rates));
    const isCouple = settings.isCouple === undefined ? states.length > 1 : Boolean(settings.isCouple);
    const {
        homeowner,
        personalAssets,
        otherFinancialInvestments,
        annualLivingExpenses: expenses,
        expensesIndexation,
        thresholdIndexation,
        includeAgePension,
    } = settings;

    const context = {
        isCouple,
        homeowner,
        personalAssets,
        otherFinancialInvestments,
        expenses,
        thresholdIndexation: thresholdIndexation * 100,
        expensesIndexation: expensesIndexation * 100,
    };

    const totalStartingBalance = states.reduce((total, state) => total + state.startingBalance, 0);
    const totalTopUp = states.reduce((total, state) => total + state.nccTopUp, 0);
    const totalWithdrawal = states.reduce((total, state) => total + state.withdrawal, 0);
    const hasAdjustments = states.some((state) => state.nccTopUp > 0 || state.withdrawal > 0);
    const canProject = expenses > 0
        || states.some((state) => (
            state.ageAtStart !== null
            && (state.opening > 0 || state.nccTopUp > 0 || state.withdrawal > 0 || state.extraWithdrawal > 0)
        ));

    if (!canProject) {
        return {
            people: states.map((state) => ({
                rows: [],
                minimumRows: [],
                startingBalance: state.startingBalance,
                nccTopUp: state.nccTopUp,
                withdrawal: state.withdrawal,
                hasAdjustments: state.nccTopUp > 0 || state.withdrawal > 0,
            })),
            rows: [],
            metrics: emptyMetrics(context),
            hasAdjustments,
        };
    }

    let otherFinancialBalance = otherFinancialInvestments;
    let randomSeed = 987654321;
    const drawRandom = () => {
        randomSeed = nextRandomSeed(randomSeed);
        return randomSeed / 0x7fffffff;
    };
    const cashRows = [];
    const deemingRate = rates.agePension.deemUpperRate;

    for (let yearIndex = 0; yearIndex < PROJECTION_YEARS; yearIndex += 1) {
        const year = yearIndex + 1;

        states.forEach((state) => {
            if (state.nccOffset === yearIndex && yearIndex > 0) state.balance += state.nccTopUp;
        });

        const active = states.map((state) => state.ageAtStart !== null && state.balance > 0);
        const ages = states.map((state) => (
            state.ageAtStart === null ? null : state.ageAtStart + yearIndex
        ));
        const earnings = states.map((state, index) => (
            active[index] ? state.balance * state.returnRate : 0
        ));
        const minimumPayments = states.map((state, index) => (
            active[index] ? state.balance * getMinimumDrawdownRate(ages[index]) : 0
        ));
        const closingMinimum = states.map((state, index) => (
            active[index] ? Math.max(0, state.balance + earnings[index] - minimumPayments[index]) : 0
        ));
        const minimumAssets = closingMinimum.reduce((total, value) => total + value, 0);

        otherFinancialBalance *= 1 + deemingRate;
        const otherFinancialGrown = otherFinancialBalance;
        const indexation = (1 + thresholdIndexation) ** yearIndex;
        const eligibleCount = ages.reduce(
            (total, age) => total + Number(age !== null && age >= AGE_PENSION_AGE),
            0,
        );
        const expenseForYear = expenses * ((1 + expensesIndexation) ** (leadYears + yearIndex));

        // Draw the random year once, in client-then-partner order, before the solve.
        const extraApplies = states.map((state) => {
            if (state.extraWithdrawal <= 0 || state.withdrawalFrequency === 0) return false;
            const randomValue = state.withdrawalFrequency === -1 ? drawRandom() : 1;
            return withdrawalApplies(state.withdrawalFrequency, yearIndex, randomValue);
        });

        let agePensionResult = calculateAgePension({
            assessableAssets: minimumAssets + personalAssets + otherFinancialGrown,
            financialAssets: minimumAssets + otherFinancialGrown,
            isCouple,
            homeowner,
            indexation,
            eligibleCount,
            rates: rates.agePension,
        });
        let agePension = includeAgePension ? agePensionResult.pension : 0;

        let additional = states.map(() => 0);
        let pensionPaid = minimumPayments.slice();
        let closing = closingMinimum.slice();
        let extraPaid = states.map(() => 0);
        let drawdownTotal = minimumPayments.reduce((total, value) => total + value, 0);
        let financialDrawdown = 0;
        let financialEnd = otherFinancialGrown;
        let totalIncome = drawdownTotal;
        let surplus = 0;

        for (let iteration = 0; iteration < 40; iteration += 1) {
            const minimumDrawdown = minimumPayments.reduce((total, value) => total + value, 0);
            const shortfall = expenseForYear - (minimumDrawdown + agePension);
            const weights = states.map((state, index) => (active[index] ? state.balance : 0));
            additional = shortfall > 0
                ? allocateByBalance(shortfall, closingMinimum, weights)
                : states.map(() => 0);

            pensionPaid = minimumPayments.map((payment, index) => payment + additional[index]);
            const drawdown = pensionPaid.reduce((total, value) => total + value, 0);
            closing = states.map((state, index) => (
                active[index] ? Math.max(0, state.balance + earnings[index] - pensionPaid[index]) : 0
            ));

            extraPaid = states.map((state, index) => (
                extraApplies[index] ? Math.min(state.extraWithdrawal, closing[index]) : 0
            ));
            closing = closing.map((value, index) => Math.max(0, value - extraPaid[index]));

            const extraTotal = extraPaid.reduce((total, value) => total + value, 0);
            drawdownTotal = drawdown + extraTotal;
            const closingAccountBasedPensions = closing.reduce((total, value) => total + value, 0);

            financialDrawdown = 0;
            financialEnd = otherFinancialGrown;
            if (closingAccountBasedPensions <= 1 && expenses > 0 && financialEnd > 0) {
                financialDrawdown = Math.min(
                    Math.max(0, expenseForYear - (drawdownTotal + agePension)),
                    financialEnd,
                );
                financialEnd = Math.max(0, financialEnd - financialDrawdown);
            }

            totalIncome = drawdownTotal + agePension + financialDrawdown;
            const roundedIncome = Math.round(drawdownTotal) + Math.round(agePension) + Math.round(financialDrawdown);
            surplus = roundedIncome - Math.round(expenseForYear);
            const financialFinal = financialEnd + (surplus > 0 ? surplus : 0);

            const updatedPension = calculateAgePension({
                assessableAssets: closingAccountBasedPensions + personalAssets + financialFinal,
                financialAssets: closingAccountBasedPensions + financialFinal,
                isCouple,
                homeowner,
                indexation,
                eligibleCount,
                rates: rates.agePension,
            });
            const updatedAmount = includeAgePension ? updatedPension.pension : 0;
            agePensionResult = updatedPension;
            financialEnd = financialFinal;

            if (Math.abs(updatedAmount - agePension) < 0.5) {
                agePension = updatedAmount;
                break;
            }
            agePension = (0.5 * agePension) + (0.5 * updatedAmount);
        }

        otherFinancialBalance = financialEnd;
        const closingAccountBasedPensions = closing.reduce((total, value) => total + value, 0);
        const financialYear = anchorYear + year;

        states.forEach((state, index) => {
            const wipedAtStart = yearIndex === 0
                && !active[index]
                && state.ageAtStart !== null
                && state.nccOffset <= 0
                && (state.startingBalance > 0 || state.withdrawal > 0 || state.nccTopUp > 0);
            if (!active[index] && !wipedAtStart) return;

            const topUp = year === state.topUpYear ? state.nccTopUp : 0;
            if (active[index] && state.minimumBalance > 0) {
                const minimumOpening = state.minimumBalance;
                const minimumEarnings = minimumOpening * state.returnRate;
                const minimumRate = getMinimumDrawdownRate(ages[index]);
                const minimumPayment = minimumOpening * minimumRate;
                state.minimumBalance = Math.max(0, minimumOpening + minimumEarnings - minimumPayment);
                state.minimumRows.push({
                    openingBalance: minimumOpening,
                    closingBalance: state.minimumBalance,
                });
            } else {
                state.minimumRows.push({ openingBalance: 0, closingBalance: 0 });
            }

            state.rows.push({
                key: String(year),
                year,
                financialYear,
                age: ages[index],
                openingBalance: year === 1
                    ? state.startingBalance
                    : state.balance - (state.nccOffset === yearIndex ? state.nccTopUp : 0),
                calculatedOpeningBalance: active[index] ? state.balance : 0,
                topUp,
                oneOffWithdrawal: year === 1 ? state.withdrawal : 0,
                earnings: earnings[index],
                minimumRate: ages[index] === null ? 0 : getMinimumDrawdownRate(ages[index]),
                annualPayment: pensionPaid[index] + extraPaid[index],
                closingBalance: closing[index],
            });
            state.balance = closing[index];
        });

        cashRows.push({
            key: String(year),
            year,
            financialYear,
            age: isCouple ? `${ages[0] ?? '—'} / ${ages[1] ?? '—'}` : `${ages[0] ?? '—'}`,
            openingBalance: totalStartingBalance,
            topUp: states.reduce((total, state) => total + (year === state.topUpYear ? state.nccTopUp : 0), 0),
            oneOffWithdrawal: year === 1 ? totalWithdrawal : 0,
            closingBalance: closingAccountBasedPensions,
            financialInvestment: otherFinancialBalance,
            otherInvestments: financialDrawdown,
            assessableAssets: closingAccountBasedPensions + personalAssets + otherFinancialBalance,
            deemedIncome: agePensionResult.deemedIncome,
            agePension: eligibleCount > 0 ? agePension : null,
            annualPayment: drawdownTotal,
            totalIncome,
            surplus: expenses > 0 ? surplus : null,
            balance: closingAccountBasedPensions,
            yearLabel: String(financialYear),
            livingExpenses: expenseForYear,
            eligible: eligibleCount > 0,
        });
    }

    const firstEligibleRow = cashRows.find((row) => row.eligible);
    const firstShortfallRow = expenses > 0 ? cashRows.find((row) => row.surplus < -1) : null;
    const firstYearPosition = cashRows[0]?.surplus;

    return {
        people: states.map((state) => ({
            rows: state.rows,
            minimumRows: state.minimumRows,
            startingBalance: state.startingBalance,
            nccTopUp: state.nccTopUp,
            withdrawal: state.withdrawal,
            hasAdjustments: state.nccTopUp > 0 || state.withdrawal > 0,
        })),
        rows: cashRows,
        metrics: {
            ...buildMetrics(cashRows, totalStartingBalance, totalTopUp, totalWithdrawal, 'projection complete'),
            firstYearPension: firstEligibleRow ? formatCurrency(firstEligibleRow.agePension || 0) : '—',
            firstYearPensionSubtext: 'once Age Pension age',
            totalPension: formatCurrency(cashRows.reduce((total, row) => total + (row.agePension || 0), 0)),
            totalPensionSubtext: 'across projection',
            expensesMet: firstShortfallRow ? `until FY ${firstShortfallRow.financialYear}` : 'full projection',
            expensesMetSubtext: firstShortfallRow ? 'then a shortfall opens' : 'income covers expenses',
            firstYearPosition: firstYearPosition === null || firstYearPosition === undefined
                ? '—'
                : firstYearPosition < 0
                    ? `(${formatCurrency(Math.abs(firstYearPosition))})`
                    : formatCurrency(firstYearPosition),
            positionSubtext: 'surplus / (shortfall)',
            ...context,
        },
        hasAdjustments,
    };
}

function presentCashflow(result) {
    return {
        projections: result.people,
        rows: result.rows,
        chartData: result.rows.map((row) => ({
            ...row,
            annualPayment: row.annualPayment,
            agePension: row.agePension || 0,
            otherInvestments: row.otherInvestments || 0,
        })),
        metrics: result.metrics,
        hasAdjustments: result.hasAdjustments,
    };
}

function emptySchedule() {
    return {
        rows: [],
        minimumRows: [],
        startingBalance: 0,
        nccTopUp: 0,
        withdrawal: 0,
        hasAdjustments: false,
    };
}

export function buildRetirementModel(reviewData = {}) {
    const data = reviewData || {};
    const rates = readCalculationRates(data.reviewRateReference);
    const inputs = readRetirementInputs(data);
    const expenseMode = inputs.usesHouseholdDrawdown;
    const householdSettings = { ...inputs };

    const clientRun = inputs.isCouple
        ? projectHousehold([inputs.client, inputs.partner], householdSettings, rates)
        : projectHousehold([inputs.client], { ...householdSettings, isCouple: false }, rates);
    const partnerHousehold = expenseMode && !inputs.isCouple
        ? projectHousehold([inputs.partner], { ...householdSettings, isCouple: false }, rates)
        : null;

    const clientSchedule = expenseMode
        ? clientRun.people[0]
        : projectMinimumSchedule(inputs.client, inputs.pensionStartDate, rates);
    const partnerSchedule = expenseMode
        ? (inputs.isCouple ? clientRun.people[1] : partnerHousehold?.people?.[0])
        : projectMinimumSchedule(inputs.partner, inputs.pensionStartDate, rates);

    return {
        client: presentPerson(clientSchedule || emptySchedule(), expenseMode),
        partner: presentPerson(partnerSchedule || emptySchedule(), expenseMode),
        cashflow: presentCashflow(clientRun),
    };
}

export function calculateRetirementAdequacyData(reviewData = {}, selectedProfile = 'client') {
    const model = buildRetirementModel(reviewData);
    if (selectedProfile === 'partner') return model.partner;
    if (selectedProfile === 'cashflow') return model.cashflow;
    return model.client;
}
