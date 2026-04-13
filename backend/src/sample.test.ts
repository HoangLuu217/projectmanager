export const sum = (a: number, b: number): number => {
    return a + b;
};

describe('Sample Test', () => {
    it('should return the sum of two numbers', () => {
        expect(sum(1, 2)).toBe(3);
    });
});
