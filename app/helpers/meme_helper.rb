module MemeHelper
  # Download file name for a saved Meme, e.g. "round-2-ada.png". The nickname is reduced to a filename-safe slug
  # (a nickname with nothing safe in it, such as emoji only, becomes "player").
  def meme_download_name(round, meme)
    nickname = meme.game_player.nickname.to_s.parameterize.presence || 'player'
    "round-#{round.number}-#{nickname}.png"
  end

  # Download file name for the Meme under vote, which must not name its maker, e.g. "round-2-meme-3.png".
  def anonymous_meme_download_name(meme)
    "round-#{meme.round.number}-meme-#{meme.position.to_i + 1}.png"
  end
end
