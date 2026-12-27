import React, { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView } from "react-native";
import { COLORS } from "../constants/colors";
import Button from "../components/Button";

const API_BASE = process.env.EXPO_PUBLIC_API_URL || "http://localhost:8080";

export function BriefingChatSection({ state, colors, ownApiKey, selectedProvider, onSettingChange }) {
  const [messages, setMessages] = useState([
    { role: "assistant", text: "Hello! Ask me anything about your sales trends, inventory health, or tell me to update restock notification thresholds." }
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSend = async () => {
    if (!input.trim() || loading) return;
    const userMsg = input.trim();
    setInput("");
    const nextMessages = [...messages, { role: "user", text: userMsg }];
    setMessages(nextMessages);
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/business-briefing/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: selectedProvider,
          userApiKey: ownApiKey,
          message: userMsg,
          analytics: { stockHealth: state.items?.length || 0 },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reach chat server");

      let reply = data.reply || "Done.";
      if (reply.includes("[SET_ALERT_THRESHOLD:")) {
        const match = reply.match(/\[SET_ALERT_THRESHOLD:\s*(\d+)\]/);
        if (match && onSettingChange) {
          onSettingChange({ restockThreshold: parseInt(match[1], 10) });
          reply += "\n\n✓ Updated restock threshold to " + match[1] + " units based on your instruction.";
        }
      }
      if (reply.includes("[SET_NOTIFICATION_ENABLED:")) {
        const match = reply.match(/\[SET_NOTIFICATION_ENABLED:\s*(true|false)\]/i);
        if (match && onSettingChange) {
          onSettingChange({ notificationsEnabled: match[1].toLowerCase() === "true" });
          reply += "\n\n✓ Updated notification settings.";
        }
      }

      setMessages([...nextMessages, { role: "assistant", text: reply }]);
    } catch (err) {
      setMessages([...nextMessages, { role: "assistant", text: "Error: " + (err.message || "Could not complete request.") }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.chatBox, { borderColor: colors.border }]}>
      <Text style={[styles.chatHeader, { color: colors.textHeader }]}>Ask AI & Automate Settings</Text>
      <ScrollView style={styles.messageScroll} contentContainerStyle={styles.messageContainer}>
        {messages.map((m, i) => (
          <View key={i} style={[styles.bubble, m.role === "user" ? { backgroundColor: colors.primary, alignSelf: "flex-end" } : { backgroundColor: colors.border, alignSelf: "flex-start" }]}>
            <Text style={{ color: m.role === "user" ? colors.background : colors.textHeader, fontSize: 13 }}>{m.text}</Text>
          </View>
        ))}
      </ScrollView>
      <View style={styles.inputRow}>
        <TextInput
          style={[styles.input, { borderColor: colors.border, color: colors.textHeader }]}
          placeholder="e.g., Set restock alert to 10 units..."
          placeholderTextColor={colors.textMuted}
          value={input}
          onChangeText={setInput}
        />
        <Button title={loading ? "..." : "Send"} onPress={handleSend} style={styles.sendButton} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chatBox: { borderWidth: 1, borderRadius: 12, padding: 12, marginTop: 16 },
  chatHeader: { fontSize: 15, fontWeight: "800", marginBottom: 10 },
  messageScroll: { height: 160, marginBottom: 10 },
  messageContainer: { gap: 8 },
  bubble: { padding: 10, borderRadius: 10, maxWidth: "85%" },
  inputRow: { flexDirection: "row", gap: 8 },
  input: { flex: 1, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, height: 40, fontSize: 13 },
  sendButton: { paddingVertical: 8, paddingHorizontal: 16 },
});
