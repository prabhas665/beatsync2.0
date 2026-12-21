
class MusicRoom:

    def __init__(self):
        self.rooms = {}

    def create_room(self, room_id, host):
        self.rooms[room_id] = {
            "host": host,
            "participants": [host],
            "current_song": None
        }

    def join_room(self, room_id, participant):
        if room_id in self.rooms:
            self.rooms[room_id]["participants"].append(participant)
            return True
        return False

    def play_song(self, room_id, song):
        if room_id in self.rooms:
            self.rooms[room_id]["current_song"] = song
            return True
        return False
