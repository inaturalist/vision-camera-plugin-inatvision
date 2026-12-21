import { factory } from '../factory';
import { addLogListener } from '../index';

describe('addLogListener', () => {
  it('passes the callback to the native side and returns its subscription', () => {
    const subscription = { remove: jest.fn() };
    jest.mocked(factory.addOnLogListener).mockReturnValueOnce(subscription);
    const callback = jest.fn();

    expect(addLogListener(callback)).toBe(subscription);
    expect(factory.addOnLogListener).toHaveBeenCalledWith(callback);
  });
});
