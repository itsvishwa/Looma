/**
 * "Money words explained": one place for every financial term Looma shows.
 * Keep each `short` to one or two friendly sentences a 12-year-old could follow.
 * Contributors: improve wording or add translations here.
 */
export interface GlossaryEntry {
  term: string;
  short: string;
  example?: string;
  tip?: string;
}

export const GLOSSARY = {
  "net-worth": {
    term: "Net worth",
    short: "Everything you own minus everything you owe.",
    example: "You have 500,000 in the bank and owe 120,000 on a card, so your net worth is 380,000.",
    tip: "Watching it slowly go up over months matters more than any single day.",
  },
  assets: {
    term: "Assets",
    short: "Things you own that are worth money, such as bank balances, cash or fixed deposits.",
  },
  liabilities: {
    term: "Liabilities",
    short: "Money you owe to someone else, such as a credit card bill or a loan.",
  },
  balance: {
    term: "Balance",
    short: "How much money is in an account right now. For a credit card, it is how much you owe.",
  },
  "opening-balance": {
    term: "Opening balance",
    short: "The amount an account had on the day you started tracking it in Looma. Everything after is added on top.",
  },
  "cash-available": {
    term: "Cash available",
    short: "Money you can actually spend today: your bank accounts plus cash in hand. Card limits don't count.",
  },
  "card-debt": {
    term: "Card debt",
    short: "The total you currently owe across all your credit cards.",
  },
  "credit-limit": {
    term: "Credit limit",
    short: "The most the bank lets you spend on the card before you pay it back.",
  },
  "available-credit": {
    term: "Available credit",
    short: "How much more you could spend on the card right now: the limit minus what you owe.",
  },
  utilization: {
    term: "Utilization",
    short: "How much of your card limit you've used, as a percentage.",
    example: "You owe 45,000 on a 100,000 limit, so utilization is 45%.",
    tip: "Keeping it under 30% is considered healthy and helps your credit score.",
  },
  "statement-date": {
    term: "Statement date",
    short: "The day each month the bank adds up your card spending and sends you the bill.",
  },
  "due-date": {
    term: "Due date",
    short: "The last day to pay your card bill without a late fee or interest.",
    tip: "Paying the full amount by this date means you pay zero interest.",
  },
  "statement-balance": {
    term: "Statement balance",
    short: "The total on your latest card bill. Pay this in full to avoid interest.",
  },
  "minimum-due": {
    term: "Minimum due",
    short: "The smallest payment the bank accepts to avoid a late fee. Interest is still charged on the rest.",
    tip: "Paying only the minimum is the most expensive way to use a card.",
  },
  unbilled: {
    term: "Unbilled amount",
    short: "Card spending since your last statement. It will appear on the next bill.",
  },
  "installment-plan": {
    term: "Installment plan",
    short: "Something bought on the card and paid off in equal monthly parts, e.g. a phone over 12 months.",
    tip: "The whole price counts as owed straight away (so your available credit drops), but each statement only bills one installment. Usually interest-free if each bill is paid in full.",
  },
  apr: {
    term: "APR (annual interest rate)",
    short: "How much interest the bank charges per year on money you owe, shown as a percentage.",
    example: "At 24% APR, owing 100,000 for a whole month costs about 2,000 in interest (24% ÷ 12 months).",
  },
  interest: {
    term: "Interest",
    short: "The price of borrowing money, or the reward for saving it. Banks charge it on debts and pay it on deposits.",
  },
  "estimated-interest": {
    term: "Estimated interest",
    short: "Roughly what one month of interest would cost if you don't pay the card off. Banks calculate it daily, so the real number differs a little.",
  },
  income: {
    term: "Income",
    short: "Money coming in to you, such as salary, freelance payments or gifts.",
  },
  expense: {
    term: "Expense",
    short: "Money going out for something you bought or paid for.",
  },
  transfer: {
    term: "Transfer",
    short: "Moving your own money between your own accounts. It isn't spending, so it doesn't count as an expense.",
    example: "Paying your credit card bill from your bank account is a transfer. The spending was already counted when you used the card.",
  },
  adjustment: {
    term: "Balance adjustment",
    short: "A correction so Looma matches what your bank says, for when something was missed or entered wrong.",
  },
  reconcile: {
    term: "Reconcile",
    short: "Checking that the balance in Looma matches the real balance in your bank app, and fixing any difference.",
  },
  "base-currency": {
    term: "Base currency",
    short: "Your home currency. Totals like net worth are shown in it, even if some accounts use other currencies.",
  },
  "exchange-rate": {
    term: "Exchange rate",
    short: "How much one currency is worth in another.",
    example: "If 1 USD = 300 LKR, then 50 USD is worth 15,000 LKR.",
  },
  category: {
    term: "Category",
    short: "A label for what the money was for, such as Groceries, Transport or Rent. It helps you see where your money goes.",
  },
  payee: {
    term: "Payee",
    short: "Who you paid, or who paid you: a shop, a person or a company.",
  },
  emi: {
    term: "EMI (monthly instalment)",
    short: "The fixed amount you pay every month on a loan. Part of it pays the loan down and part of it is interest.",
  },
  principal: {
    term: "Principal",
    short: "The original amount you borrowed (or deposited), not counting interest.",
  },
  amortization: {
    term: "Amortization schedule",
    short: "A month-by-month table of how each loan payment splits between interest and paying down the loan.",
  },
  "fixed-deposit": {
    term: "Fixed deposit (FD)",
    short: "Money you lock in a bank for a set time in exchange for a higher interest rate.",
  },
  maturity: {
    term: "Maturity",
    short: "The date a fixed deposit or loan ends, when the money (plus interest) is paid out or the debt is fully paid.",
  },
  "accrued-interest": {
    term: "Accrued interest",
    short: "Interest that has built up so far but hasn't been paid out yet.",
  },
  budget: {
    term: "Budget",
    short: "A spending limit you set for yourself for a category each month.",
  },
  rollover: {
    term: "Rollover",
    short: "Unspent budget from one month carries over and is added to next month's budget.",
  },
  "cash-flow": {
    term: "Cash flow",
    short: "Money coming in versus money going out over a period. Positive means more came in than went out.",
  },
  recurring: {
    term: "Recurring",
    short: "Something that repeats on a schedule, such as salary, rent or a subscription.",
  },
  "reducing-balance": {
    term: "Reducing balance vs flat rate",
    short: "Reducing balance: interest is charged only on what you still owe, so it shrinks every month. Flat rate: interest is charged on the full original amount the whole time.",
    example: "At 12% on 1,000,000, the first month's interest is 10,000 either way. Halfway through, reducing balance charges about 5,000 a month, but flat rate still charges 10,000.",
    tip: "A flat rate sounds lower than a reducing rate but often costs more. Compare the total interest.",
  },
  compounding: {
    term: "Compounding",
    short: "When interest is added to your deposit, so the next interest is earned on the interest too. The more often, the more you earn.",
    example: "100,000 at 12% for a year earns 12,000 paid at the end, but 12,683 if interest is added every month.",
  },
  prepayment: {
    term: "Prepayment",
    short: "Paying extra towards a loan on top of the usual monthly payment. It cuts the interest you'd pay and can end the loan sooner.",
  },
  "outstanding": {
    term: "Outstanding",
    short: "How much of a loan you still have to pay back, not counting future interest.",
  },
  "owes-you": {
    term: "Owes you / you owe",
    short: "Money between you and another person. Lending isn't spending and borrowing isn't income: Looma keeps it separate until it's paid back.",
  },
  "settle-up": {
    term: "Settle up",
    short: "Paying back (or being paid back) whatever is left between you and someone, so you're even.",
  },
  goal: {
    term: "Savings goal",
    short: "An amount you want to save by a date. Looma shows how much to put aside each month to get there.",
  },
  forecast: {
    term: "Cash-flow forecast",
    short: "A look ahead at your bank and cash balances, using what Looma knows is coming: salary, bills, card dues, loan payments and deposits maturing.",
    tip: "It's a guide, not a promise. Everyday spending isn't included, so leave some room.",
  },
  "net-worth-history": {
    term: "Net worth over time",
    short: "Your net worth at the end of each month. A slow, steady climb matters more than any single month.",
  },
} satisfies Record<string, GlossaryEntry>;

export type GlossaryId = keyof typeof GLOSSARY;

export function glossaryEntries(): Array<[GlossaryId, GlossaryEntry]> {
  return (Object.entries(GLOSSARY) as Array<[GlossaryId, GlossaryEntry]>).sort((a, b) =>
    a[1].term.localeCompare(b[1].term),
  );
}
