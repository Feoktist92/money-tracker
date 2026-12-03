import { Keyboard } from 'react-native';
import { act, create } from 'react-test-renderer';

import { useKeyboardInset } from './useKeyboardInset';

type Handler = (event: { endCoordinates: { height: number } }) => void;

function Probe({ onValue }: { onValue: (height: number) => void }) {
  onValue(useKeyboardInset());
  return null;
}

afterEach(() => jest.restoreAllMocks());

describe('useKeyboardInset', () => {
  it('0, пока клавиатуры нет; высота после показа; снова 0 после скрытия', () => {
    const handlers: Record<string, Handler> = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, handler: Handler) => {
      handlers[name] = handler;
      return { remove: jest.fn() };
    }) as never);
    let value = -1;
    act(() => {
      create(<Probe onValue={(height) => (value = height)} />);
    });
    expect(value).toBe(0);
    act(() => handlers['keyboardDidShow']!({ endCoordinates: { height: 320 } }));
    expect(value).toBe(320);
    act(() => handlers['keyboardDidHide']!({ endCoordinates: { height: 0 } }));
    expect(value).toBe(0);
  });

  it('при размонтировании подписки снимаются', () => {
    const remove = jest.fn();
    jest.spyOn(Keyboard, 'addListener').mockImplementation((() => ({ remove })) as never);
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<Probe onValue={() => undefined} />);
    });
    act(() => tree.unmount());
    expect(remove).toHaveBeenCalledTimes(2);
  });
});
