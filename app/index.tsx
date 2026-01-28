import { useState, useEffect } from "react";
import { View, Text, TextInput, Button, FlatList, StyleSheet, Pressable, } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Device from "expo-device";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

Notifications.setNotificationHandler({
  handleNotification: async () => {
    return {
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    } as any;
  },
});


type ItemType = {
  id: string;
  name: string;
  count: number;
  lastIntake: string;
  history: string[];
};

const get12HourTime = () => {
  const date = new Date();
  let hours = date.getHours();
  const minutes = date.getMinutes();
  const ampm = hours >= 12 ? "PM" : "AM";

  hours = hours % 12;
  hours = hours ? hours : 12; // 0 → 12

  const formattedMinutes = minutes < 10 ? `0${minutes}` : minutes;

  return `${hours}:${formattedMinutes} ${ampm}`;
};

// ✅ WEB NOTIFICATION HELPERS
const requestWebNotificationPermission = async () => {
  if (!("Notification" in window)) {
    console.log("Web notifications not supported");
    return;
  }

  const permission = await Notification.requestPermission();
  console.log("Web notification permission:", permission);
};

const scheduleWebNotification = (
  seconds: number,
  itemName: string
) => {
  if (Notification.permission !== "granted") {
    alert("Please allow notifications in browser");
    return;
  }

  setTimeout(() => {
    new Notification("Intake Reminder ⏰", {
      body: `Time for ${itemName}`,
    });
  }, seconds * 1000);
};



export default function HomeScreen() {
  const [name, setName] = useState("");
  const [items, setItems] = useState<ItemType[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAlarmUI, setShowAlarmUI] = useState<string | null>(null);
  const [hours, setHours] = useState("");
  const [minutes, setMinutes] = useState("");
  const [seconds, setSeconds] = useState("");
  const [alarmEndTime, setAlarmEndTime] = useState<{ [key: string]: number }>({});
  const [now, setNow] = useState(Date.now());


  useEffect(() => {
    const loadData = async () => {
      try {
        const saved = await AsyncStorage.getItem("intakeData");
        if (saved) {
          setItems(JSON.parse(saved));
        }
      } catch (e) {
        console.log("Load error", e);
      } finally {
        setHydrated(true);
      }
    };

    loadData();
  }, []);


  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem("intakeData", JSON.stringify(items));
  }, [items, hydrated]);

  const addItem = () => {
    if (!name.trim()) return;

    setItems([
      ...items,
      {
        id: Date.now().toString(),
        name,
        count: 0,
        lastIntake: "—",
        history: [],
      },
    ]);

    setName("");
  };

  useEffect(() => {
  if (Platform.OS === "web") {
    requestWebNotificationPermission();
  } else {
    const registerForNotifications = async () => {
      const { status } = await Notifications.getPermissionsAsync();
      if (status !== "granted") {
        await Notifications.requestPermissionsAsync();
      }
    };
    registerForNotifications();
  }
}, []);


  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const incrementCount = (id: string) => {
    const time=get12HourTime();

    setItems(
      items.map((item) =>
        item.id === id
          ? {
              ...item,
              count: item.count + 1,
              lastIntake: time,
              history: [...item.history, time],
            }
          : item
      )
    );
  };

  const deleteItem = (id: string) => {
    setItems(items.filter(item => item.id !== id));
  };

  const toggleHistory = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const setCustomAlarm = async (itemId: string, itemName: string) => {
    const h = Number(hours) || 0;
    const m = Number(minutes) || 0;
    const s = Number(seconds) || 0;

    const totalSeconds = h * 3600 + m * 60 + s;
    if (totalSeconds <1) return;

    const endTime = Date.now() + totalSeconds * 1000;

    if(Platform.OS==="web"){
      scheduleWebNotification(totalSeconds, itemName);
    }
    else{
      const id=await Notifications.scheduleNotificationAsync({
        content: {
          title: "Intake Reminder ⏰",
          body: `Time for ${itemName}`,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: totalSeconds,
        },
      });
      console.log("Notification scheduled with ID:", id);
    }


    setAlarmEndTime((prev) => ({ ...prev, [itemId]: endTime }));
    setShowAlarmUI(null);
    setHours("");
    setMinutes("");
    setSeconds("");
  };



  return (
    <View style={styles.container}>
      <Text style={styles.title}>Intake Tracker</Text>

      <TextInput
        style={styles.input}
        placeholder="Enter name"
        value={name}
        onChangeText={setName}
      />

      <Button title="Add" onPress={addItem} />

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <View style={styles.card}>
            
            {/* TOP ROW */}
            <View style={styles.row}>
              <Text style={styles.name}>{item.name}</Text>

              <View style={styles.btnCol}>
                <Pressable
                  onPress={() => incrementCount(item.id)}
                  style={styles.plusBtn}
                >
                  <Text style={styles.plusText}>+</Text>
                </Pressable>

                <Pressable
                  onPress={() => deleteItem(item.id)}
                  style={styles.deleteBtn}
                >
                  <Text style={styles.deleteText}>x</Text>
                </Pressable>
              </View>

            </View>

            {/* NEXT LINE */}
            <Text>Count: {item.count}</Text>
            <Text>Last Intake: {item.lastIntake}</Text>

            {/* HISTORY TOGGLE */}
            <Pressable onPress={() => toggleHistory(item.id)}>
              <Text style={styles.historyToggle}>
                {expandedId === item.id
                  ? "▲ Hide History"
                  : "▼ View History"}
              </Text>
            </Pressable>
            
            {(() => {
              const remaining =
                alarmEndTime[item.id]
                  ? Math.floor((alarmEndTime[item.id] - Date.now()) / 1000)
                  : 0;

                if (remaining > 0) {
                  return (
                    <Text style={{ color: "green", marginTop: 6 }}>
                      ⏰ Alarm set – {remaining}s left
                    </Text>
                  );
                }

              // ⬇️ alarm finished → clear state & show Set Alarm again
                if (alarmEndTime[item.id]) {
                  setAlarmEndTime((prev) => {
                    const updated = { ...prev };
                    delete updated[item.id];
                    return updated;
                  });
              }

              return (
                <Pressable onPress={() => setShowAlarmUI(item.id)}>
                  <Text style={{ color: "#673AB7", marginTop: 6 }}>
                    ⏰ Set Alarm
                  </Text>
                </Pressable>
              );
            })()}

            {/* <Pressable
              onPress={async () => {
                await Notifications.scheduleNotificationAsync({
                  content: {
                    title: "Test Notification",
                    body: "This should appear in 5 seconds",
                  },
                  trigger: {
                    type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
                    seconds: 5,
                  },
                });
              }}
            >
              <Text>Test Notification</Text>
            </Pressable> */}

            {showAlarmUI === item.id && (
            <View style={styles.alarmPanel}>
              <View style={styles.alarmRow}>
                <TextInput
                  placeholder="H"
                  value={hours}
                  onChangeText={setHours}
                  keyboardType="numeric"
                  style={styles.timeInput}
                />
                <Text>:</Text>
                <TextInput
                  placeholder="M"
                  value={minutes}
                  onChangeText={setMinutes}
                  keyboardType="numeric"
                  style={styles.timeInput}
                />
                <Text>:</Text>
                <TextInput
                  placeholder="S"
                  value={seconds}
                  onChangeText={setSeconds}
                  keyboardType="numeric"
                  style={styles.timeInput}
                />
              </View>

              <View style={styles.alarmButtons}>
                <Pressable
                  onPress={() => setCustomAlarm(item.id, item.name)}
                  style={styles.setBtn}
                >
                  <Text style={{ color: "#fff" }}>Set</Text>
                </Pressable>

                <Pressable
                  onPress={() => setShowAlarmUI(null)}
                  style={styles.cancelBtn}
                >
                  <Text style={{ color: "#fff" }}>Cancel</Text>
                </Pressable>
              </View>
            </View>
          )}


            {/* HISTORY DROPDOWN */}
            {expandedId === item.id && (
              <View style={styles.historyBox}>
                {item.history.length === 0 ? (
                  <Text style={{ color: "#666" }}>No intake yet</Text>
                ) : (
                  item.history.map((time, index) => (
                    <Text key={index}>- {time}</Text>
                  ))
                )}
              </View>
            )}
          </View>
        )}
      />
    </View>
  );
}

/* ✅ STYLES */
const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    marginTop: 40,
    backgroundColor: "#fff",
  },
  title:{
    color: 'black',
    fontWeight: '500',
  },
  btnCol:{
    alignItems:"center",
  },
  alarmPanel: {
    marginTop: 8,
    padding: 8,
    backgroundColor: "#eee",
    borderRadius: 6,
  },

  alarmRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },

  timeInput: {
    borderWidth: 1,
    width: 40,
    padding: 4,
    marginHorizontal: 4,
    textAlign: "center",
  },

  alarmButtons: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },

  setBtn: {
    backgroundColor: "green",
    padding: 6,
    borderRadius: 6,
  },

  cancelBtn: {
    backgroundColor: "red",
    padding: 6,
    borderRadius: 6,
  },

  deleteBtn: {
    marginTop: 6,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#E53935",
    justifyContent: "center",
    alignItems: "center",
  },
  deleteText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  input: {
    borderWidth: 1,
    borderRadius: 6,
    padding: 10,
    marginBottom: 10,
  },
  card: {
    backgroundColor: "#f2f2f2",
    padding: 15,
    borderRadius: 8,
    marginVertical: 8,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  name: {
    fontSize: 18,
    fontWeight: "bold",
  },
  plusBtn: {
    backgroundColor: "#e4af1c",
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  plusText: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "900",
  },
  historyToggle: {
    color: "#2196F3",
    marginTop: 6,
  },
  historyBox: {
    marginTop: 8,
    backgroundColor: "#eaeaea",
    padding: 8,
    borderRadius: 6,
  },
});
