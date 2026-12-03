import {
  CHALLENGE_QUESTIONS,
  ChallengeQuestion,
  challengeXp,
  parseChallenge,
  scoreChallenge,
} from './challenge-rules';

const q = (correct = 1): ChallengeQuestion => ({
  question: 'What is 2 + 2?',
  options: ['3', '4', '5', '6'],
  correct,
  explanation: 'Add them.',
});
const ten = () => Array.from({ length: CHALLENGE_QUESTIONS }, () => q());

describe('challengeXp', () => {
  it('pays for finishing and for each right answer', () => {
    expect(challengeXp(0)).toBe(5);
    expect(challengeXp(7)).toBe(26);
    expect(challengeXp(10)).toBe(35);
  });
});

describe('parseChallenge', () => {
  it('accepts exactly ten good questions', () => {
    expect(parseChallenge(ten())).toHaveLength(10);
  });
  it('rejects the wrong number, shape or answer position', () => {
    expect(parseChallenge(ten().slice(1))).toBeNull();
    expect(parseChallenge(null)).toBeNull();
    expect(parseChallenge([...ten().slice(1), q(4)])).toBeNull();
    expect(parseChallenge([...ten().slice(1), q(-1)])).toBeNull();
    expect(
      parseChallenge([...ten().slice(1), { ...q(), options: ['a', 'b', 'c'] }]),
    ).toBeNull();
    expect(
      parseChallenge([
        ...ten().slice(1),
        { ...q(), options: ['a', '', 'c', 'd'] },
      ]),
    ).toBeNull();
  });
});

describe('scoreChallenge', () => {
  it('counts the right picks', () => {
    const qs = [q(0), q(1), q(2)];
    expect(scoreChallenge(qs, [0, 1, 2])).toBe(3);
    expect(scoreChallenge(qs, [0, 0, 0])).toBe(1);
    expect(scoreChallenge(qs, [])).toBe(0);
    expect(scoreChallenge(qs, [0, 1, 2, 2, 2])).toBe(3);
  });
});
