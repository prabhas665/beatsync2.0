
import unittest
from BeatSync import MusicRoom


class TestMusicRoom(unittest.TestCase):

    def setUp(self):
        self.music = MusicRoom()

    def test_create_room(self):
        self.music.create_room("BS101", "Host")
        self.assertIn("BS101", self.music.rooms)

    def test_join_room(self):
        self.music.create_room("BS101", "Host")
        result = self.music.join_room("BS101", "Participant")
        self.assertTrue(result)

    def test_invalid_room(self):
        result = self.music.join_room("BS999", "Participant")
        self.assertFalse(result)

    def test_play_song(self):
        self.music.create_room("BS101", "Host")
        result = self.music.play_song("BS101", "Song 1")
        self.assertTrue(result)


if __name__ == "__main__":
    unittest.main()
