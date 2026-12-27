import React from "react";
import { Alert, TouchableOpacity, Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";

test("simple press test", () => {
  const onPress = jest.fn();
  render(
    <TouchableOpacity testID="btn" onPress={onPress}>
      <Text>Press me</Text>
    </TouchableOpacity>
  );
  fireEvent.press(screen.getByTestId("btn"));
  expect(onPress).toHaveBeenCalled();
});
